using System.Security.Claims;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Authentication.Google;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Npgsql;

namespace League_Trader_Temple.Server.Controllers
{
    [ApiController]
    [Route("Account")]
    public class AccountController(NpgsqlDataSource dataSource, IConfiguration configuration) : ControllerBase
    {
        private readonly NpgsqlDataSource _dataSource = dataSource;
        private readonly IConfiguration _configuration = configuration;

        [HttpPost("login")]
        public async Task<IActionResult> Login([FromBody] Account account)
        {
            if (string.IsNullOrWhiteSpace(account.Username) || string.IsNullOrWhiteSpace(account.Password))
            {
                return BadRequest("Username and password are required.");
            }

            const string sql = @"SELECT id, username
            FROM account
            WHERE username = @username
            AND password_hash = @password;
            ";

            await using var cmd = _dataSource.CreateCommand(sql);
            cmd.Parameters.AddWithValue("username", account.Username.Trim());
            cmd.Parameters.AddWithValue("password", account.Password);

            await using var reader = await cmd.ExecuteReaderAsync();

            if (!await reader.ReadAsync())
            {
                return Ok(new { exists = false });
            }

            var user = new
            {
                id = reader.GetString(0),
                username = reader.GetString(1)
            };

            await SignInAsync(user.id, user.username);

            return Ok(new
            {
                exists = true,
                user
            });
        }
        [HttpPost("register")]
        public async Task<IActionResult> Register([FromBody] Account account)
        {
            if (string.IsNullOrWhiteSpace(account.Username) || string.IsNullOrWhiteSpace(account.Password))
            {
                return BadRequest("Username and password are required.");
            }
            const string sql = @"INSERT INTO account (id, name, username, email, password_hash)
            VALUES (@id, @username, @username, @username, @password);
            ";
            await using var cmd = _dataSource.CreateCommand(sql);
            var id = Guid.NewGuid().ToString();
            cmd.Parameters.AddWithValue("id", id);
            cmd.Parameters.AddWithValue("username", account.Username.Trim());
            cmd.Parameters.AddWithValue("password", account.Password);
            try
            {
                await cmd.ExecuteNonQueryAsync();
                await SignInAsync(id, account.Username.Trim());
                var user = new
                {
                    id,
                    username = account.Username
                };
                return Ok(new { success = true, user });
            }
            catch (PostgresException ex) when (ex.SqlState == "23505") // unique_violation
            {
                return Conflict(new { success = false, message = "Username already exists." });
            }
        }

        [HttpGet("google-login")]
        public IActionResult GoogleLogin()
        {
            if (string.IsNullOrWhiteSpace(_configuration["Authentication:Google:ClientId"]) ||
                string.IsNullOrWhiteSpace(_configuration["Authentication:Google:ClientSecret"]))
            {
                return Problem(
                    title: "Google login is not configured.",
                    detail: "Set Authentication:Google:ClientId and Authentication:Google:ClientSecret in user secrets or environment variables.",
                    statusCode: StatusCodes.Status503ServiceUnavailable);
            }

            var properties = new AuthenticationProperties
            {
                RedirectUri = "/Account/google-complete"
            };

            return Challenge(properties, GoogleDefaults.AuthenticationScheme);
        }

        [Authorize]
        [HttpGet("google-complete")]
        public async Task<IActionResult> GoogleComplete()
        {
            var subject = User.FindFirstValue(ClaimTypes.NameIdentifier);
            var email = User.FindFirstValue(ClaimTypes.Email);
            var name = User.FindFirstValue(ClaimTypes.Name) ?? email;

            if (string.IsNullOrWhiteSpace(subject) || string.IsNullOrWhiteSpace(email))
            {
                await HttpContext.SignOutAsync(CookieAuthenticationDefaults.AuthenticationScheme);
                return Redirect("/login?google=error");
            }

            var user = await FindOrCreateGoogleUserAsync(subject, email, name ?? email);
            await SignInAsync(user.id, user.username);

            return Redirect("/login?google=success");
        }

        [Authorize]
        [HttpGet("current-user")]
        public async Task<IActionResult> CurrentUser()
        {
            var id = User.FindFirstValue(ClaimTypes.NameIdentifier);
            var username = User.FindFirstValue(ClaimTypes.Name);

            if (string.IsNullOrWhiteSpace(id) || string.IsNullOrWhiteSpace(username))
            {
                return Unauthorized();
            }

            return Ok(new { id, username });
        }
        [HttpGet("product-listing/{productId}")]
        public async Task<IActionResult> GetProductListingsForProduct(string productId)
        {
            if (string.IsNullOrWhiteSpace(productId))
            {
                return BadRequest("ProductID is required.");
            }

            const string sql = @"
                SELECT listing.id, listing.card_condition, listing.quantity, listing.price, account.username
                FROM account_product_listing AS listing
                INNER JOIN account ON account.id = listing.account_id
                WHERE listing.product_id = @productId AND listing.quantity > 0
                ORDER BY listing.price, listing.created_at;
            ";
            await using var cmd = _dataSource.CreateCommand(sql);
            cmd.Parameters.AddWithValue("productId", productId);
            await using var reader = await cmd.ExecuteReaderAsync();

            var listings = new List<object>();
            while (await reader.ReadAsync())
            {
                listings.Add(new
                {
                    id = reader.GetValue(0).ToString(),
                    condition = reader.GetString(1),
                    quantity = reader.GetInt32(2),
                    price = reader.GetDecimal(3),
                    seller = reader.GetString(4)
                });
            }

            return Ok(listings);
        }

        [Authorize]
        [HttpGet("list-product")]
        public async Task<IActionResult> GetProductListings()
        {
            var accountId = User.FindFirstValue(ClaimTypes.NameIdentifier);
            if (string.IsNullOrWhiteSpace(accountId))
            {
                return Unauthorized();
            }

            const string sql = @"
                SELECT listing.id, listing.product_id, listing.card_condition, listing.quantity, listing.price,
                       COALESCE(card.name, 'Unknown card')
                FROM account_product_listing AS listing
                LEFT JOIN riftbound_cards AS card ON card.id = listing.product_id
                WHERE listing.account_id = @accountId;
            ";
            await using var cmd = _dataSource.CreateCommand(sql);
            cmd.Parameters.AddWithValue("accountId", accountId);
            await using var reader = await cmd.ExecuteReaderAsync();

            var listings = new List<object>();
            while (await reader.ReadAsync())
            {
                listings.Add(new
                {
                    id = reader.GetValue(0).ToString(),
                    productId = reader.GetValue(1).ToString(),
                    condition = reader.GetString(2),
                    quantity = reader.GetInt32(3),
                    price = reader.GetDecimal(4),
                    productName = reader.GetString(5)
                });
            }

            return Ok(listings);
        }
        [HttpPost("list-product")]
        public async Task<IActionResult> ListProduct([FromBody] AccountProductListing listing)
        {
            if (string.IsNullOrWhiteSpace(listing.AccountID) || string.IsNullOrWhiteSpace(listing.ProductID))
            {
                return BadRequest("AccountID and ProductID are required.");
            }
            if (listing.Price <= 0 || listing.Quantity <= 0 || !Enum.IsDefined(listing.Condition))
            {
                return BadRequest("A valid price, quantity, and condition are required.");
            }
            const string sql = @"
                INSERT INTO account_product_listing (account_id, product_id, card_condition, quantity, price)
                VALUES (@accountId, @productId, @condition, @quantity, @price);
            ";
            await using var cmd = _dataSource.CreateCommand(sql);
            cmd.Parameters.AddWithValue("accountId", listing.AccountID);
            cmd.Parameters.AddWithValue("productId", listing.ProductID);
            cmd.Parameters.AddWithValue("condition", listing.Condition.ToString());
            cmd.Parameters.AddWithValue("quantity", listing.Quantity);
            cmd.Parameters.AddWithValue("price", listing.Price);
            try
            {
                await cmd.ExecuteNonQueryAsync();
            }
            catch (PostgresException ex) when (ex.SqlState == "23505")
            {
                return Conflict(new { success = false, message = "This card is already listed in that condition." });
            }
            return Ok(new { success = true });
        }
        [HttpPut("list-product/{id}")]
        public async Task<IActionResult> UpdateProductListing(string id, [FromBody] AccountProductListing listing)
        {
            if (string.IsNullOrWhiteSpace(listing.AccountID) || string.IsNullOrWhiteSpace(listing.ProductID))
            {
                return BadRequest("AccountID and ProductID are required.");
            }
            if (listing.Price <= 0 || listing.Quantity <= 0 || !Enum.IsDefined(listing.Condition))
            {
                return BadRequest("A valid price, quantity, and condition are required.");
            }
            const string sql = @"
                UPDATE account_product_listing
                SET card_condition = @condition, quantity = @quantity, price = @price
                WHERE id = @id;
            ";
            await using var cmd = _dataSource.CreateCommand(sql);
            cmd.Parameters.AddWithValue("id", id);
            cmd.Parameters.AddWithValue("condition", listing.Condition.ToString());
            cmd.Parameters.AddWithValue("quantity", listing.Quantity);
            cmd.Parameters.AddWithValue("price", listing.Price);
            try
            {
                if (await cmd.ExecuteNonQueryAsync() == 0) return NotFound();
            }
            catch (PostgresException ex) when (ex.SqlState == "23505")
            {
                return Conflict(new { success = false, message = "This card is already listed in that condition." });
            }
            return Ok(new { success = true });
        }
        [HttpDelete("list-product/{id}")]
        public async Task<IActionResult> DeleteProductListing(string id)
        {
            const string sql = @"
                DELETE FROM account_product_listing
                WHERE id = @id;
            ";
            await using var cmd = _dataSource.CreateCommand(sql);
            cmd.Parameters.AddWithValue("id", id);
            await cmd.ExecuteNonQueryAsync();
            return Ok(new { success = true });
        }
        [HttpPost("logout")]
        public async Task<IActionResult> Logout()
        {
            await HttpContext.SignOutAsync(CookieAuthenticationDefaults.AuthenticationScheme);
            return NoContent();
        }

        private async Task<(string id, string username)> FindOrCreateGoogleUserAsync(
            string subject, string email, string name)
        {
            const string selectSql = @"
                SELECT id, username
                FROM account
                WHERE google_subject = @subject OR email = @email
                LIMIT 1;";

            await using var select = _dataSource.CreateCommand(selectSql);
            select.Parameters.AddWithValue("subject", subject);
            select.Parameters.AddWithValue("email", email);
            await using var reader = await select.ExecuteReaderAsync();

            if (await reader.ReadAsync())
            {
                var id = reader.GetString(0);
                var username = reader.GetString(1);
                await reader.DisposeAsync();

                const string linkSql = @"
                    UPDATE account
                    SET google_subject = @subject, email = @email, name = @name
                    WHERE id = @id;";
                await using var link = _dataSource.CreateCommand(linkSql);
                link.Parameters.AddWithValue("subject", subject);
                link.Parameters.AddWithValue("email", email);
                link.Parameters.AddWithValue("name", name);
                link.Parameters.AddWithValue("id", id);
                await link.ExecuteNonQueryAsync();
                return (id, username);
            }

            var newId = Guid.NewGuid().ToString();
            var usernameForGoogle = $"google_{subject}";
            const string insertSql = @"
                INSERT INTO account (id, name, username, email, password_hash, google_subject)
                VALUES (@id, @name, @username, @email, @password, @subject);";
            await using var insert = _dataSource.CreateCommand(insertSql);
            insert.Parameters.AddWithValue("id", newId);
            insert.Parameters.AddWithValue("name", name);
            insert.Parameters.AddWithValue("username", usernameForGoogle);
            insert.Parameters.AddWithValue("email", email);
            insert.Parameters.AddWithValue("password", Guid.NewGuid().ToString("N"));
            insert.Parameters.AddWithValue("subject", subject);
            await insert.ExecuteNonQueryAsync();

            return (newId, usernameForGoogle);
        }

        private Task SignInAsync(string id, string username)
        {
            var claims = new[]
            {
                new Claim(ClaimTypes.NameIdentifier, id),
                new Claim(ClaimTypes.Name, username)
            };
            var identity = new ClaimsIdentity(claims, CookieAuthenticationDefaults.AuthenticationScheme);
            return HttpContext.SignInAsync(
                CookieAuthenticationDefaults.AuthenticationScheme,
                new ClaimsPrincipal(identity));
        }
    }
}
