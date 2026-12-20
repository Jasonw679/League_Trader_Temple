using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Npgsql;

namespace League_Trader_Temple.Server.Controllers;

[ApiController]
[Route("api/checkout")]
public class CheckoutController(NpgsqlDataSource dataSource) : ControllerBase
{
    public record CartLine(string ListingId, int Quantity, decimal Price);
    public record CartRequest(CartLine[] Items);
    private record Stock(string Id, string ProductId, string SellerId, string Condition, int Quantity, decimal Price);

    [Authorize]
    [HttpGet("orders/{id}")]
    public async Task<IActionResult> GetOrder(string id, CancellationToken ct)
    {
        var buyerId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (string.IsNullOrEmpty(buyerId)) return Unauthorized();
        await using var connection = await dataSource.OpenConnectionAsync(ct);
        await using var command = new NpgsqlCommand("""
            SELECT o.id, o.total, o.created_at, i.product_id, COALESCE(c.name, 'Unknown card'),
                   i.card_condition, i.quantity, i.price
            FROM "order" o
            JOIN order_item i ON i.order_id = o.id
            LEFT JOIN riftbound_cards c ON c.id = i.product_id
            WHERE o.id = @id AND o.buyer_id = @buyer
            """, connection);
        command.Parameters.AddWithValue("id", id);
        command.Parameters.AddWithValue("buyer", buyerId);
        await using var reader = await command.ExecuteReaderAsync(ct);
        if (!await reader.ReadAsync(ct)) return NotFound();
        var orderId = reader.GetString(0);
        var total = reader.GetDecimal(1);
        var createdAt = reader.GetDateTime(2);
        var items = new List<object>();
        do
        {
            items.Add(new { productId = reader.GetString(3), name = reader.GetString(4), condition = reader.GetString(5),
                quantity = reader.GetInt32(6), price = reader.GetDecimal(7) });
        } while (await reader.ReadAsync(ct));
        return Ok(new { orderId, total, createdAt, items });
    }

    [HttpPost("validate")]
    public async Task<IActionResult> Validate(CartRequest request, CancellationToken ct)
    {
        if (!ValidRequest(request)) return BadRequest("Invalid cart.");
        await using var connection = await dataSource.OpenConnectionAsync(ct);
        var results = new List<object>();
        foreach (var line in request.Items)
        {
            var stock = await ReadStock(connection, null, line.ListingId, ct);
            results.Add(new
            {
                listingId = line.ListingId,
                available = stock?.Quantity ?? 0,
                price = stock?.Price,
                valid = stock is not null && stock.Quantity >= line.Quantity && stock.Price == line.Price
            });
        }
        return Ok(results);
    }

    [Authorize]
    [HttpPost]
    public async Task<IActionResult> PlaceOrder(CartRequest request, CancellationToken ct)
    {
        var buyerId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (string.IsNullOrEmpty(buyerId)) return Unauthorized();
        if (!ValidRequest(request)) return BadRequest("Invalid cart.");

        await using var connection = await dataSource.OpenConnectionAsync(ct);
        await using var transaction = await connection.BeginTransactionAsync(ct);
        var lines = new List<(Stock Stock, int Quantity)>();
        foreach (var line in request.Items.OrderBy(item => item.ListingId, StringComparer.Ordinal))
        {
            var stock = await ReadStock(connection, transaction, line.ListingId, ct);
            if (stock is null || stock.Quantity < line.Quantity || stock.Price != line.Price)
                return Conflict(new { message = "A listing changed or is no longer available. Refresh your cart." });
            lines.Add((stock, line.Quantity));
        }

        var orderId = Guid.NewGuid().ToString();
        var total = lines.Sum(line => line.Stock.Price * line.Quantity);
        await using (var order = new NpgsqlCommand(
            "INSERT INTO \"order\" (id, buyer_id, total) VALUES (@id, @buyer, @total)", connection, transaction))
        {
            order.Parameters.AddWithValue("id", orderId);
            order.Parameters.AddWithValue("buyer", buyerId);
            order.Parameters.AddWithValue("total", total);
            await order.ExecuteNonQueryAsync(ct);
        }
        foreach (var (stock, quantity) in lines)
        {
            await using var command = new NpgsqlCommand("""
                INSERT INTO order_item (order_id, listing_id, product_id, seller_id, card_condition, quantity, price)
                VALUES (@order, @listing, @product, @seller, @condition, @quantity, @price);
                DELETE FROM account_product_listing WHERE id = @listing;
                """, connection, transaction);
            command.Parameters.AddWithValue("order", orderId);
            command.Parameters.AddWithValue("listing", stock.Id);
            command.Parameters.AddWithValue("product", stock.ProductId);
            command.Parameters.AddWithValue("seller", stock.SellerId);
            command.Parameters.AddWithValue("condition", stock.Condition);
            command.Parameters.AddWithValue("quantity", quantity);
            command.Parameters.AddWithValue("price", stock.Price);
            await command.ExecuteNonQueryAsync(ct);
        }
        await transaction.CommitAsync(ct);
        return Ok(new { orderId, total });
    }

    private static bool ValidRequest(CartRequest? request) =>
        request?.Items is { Length: > 0 and <= 100 } &&
        request.Items.All(line => line is not null && !string.IsNullOrWhiteSpace(line.ListingId) && line.Quantity > 0 && line.Price > 0) &&
        request.Items.Select(line => line.ListingId).Distinct().Count() == request.Items.Length;

    private static async Task<Stock?> ReadStock(NpgsqlConnection connection, NpgsqlTransaction? transaction, string id, CancellationToken ct)
    {
        var sql = "SELECT id, product_id, account_id, card_condition, quantity, price FROM account_product_listing WHERE id = @id";
        if (transaction is not null) sql += " FOR UPDATE";
        await using var command = new NpgsqlCommand(sql, connection, transaction);
        command.Parameters.AddWithValue("id", id);
        await using var reader = await command.ExecuteReaderAsync(ct);
        return await reader.ReadAsync(ct)
            ? new Stock(reader.GetString(0), reader.GetString(1), reader.GetString(2), reader.GetString(3), reader.GetInt32(4), reader.GetDecimal(5))
            : null;
    }
}
