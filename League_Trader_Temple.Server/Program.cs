using League_Trader_Temple.Server.Database;
using League_Trader_Temple.Server.Service;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Authentication.Google;
using Npgsql;

var builder = WebApplication.CreateBuilder(args);

// Add services to the container.

builder.Services.AddControllers();
var googleClientId = builder.Configuration["Authentication:Google:ClientId"];
var googleClientSecret = builder.Configuration["Authentication:Google:ClientSecret"];

var authentication = builder.Services
    .AddAuthentication(options =>
    {
        options.DefaultAuthenticateScheme = CookieAuthenticationDefaults.AuthenticationScheme;
        options.DefaultSignInScheme = CookieAuthenticationDefaults.AuthenticationScheme;
    })
    .AddCookie(options =>
    {
        options.Cookie.Name = "league-trader-auth";
        options.LoginPath = "/Account/google-login";
        options.ExpireTimeSpan = TimeSpan.FromDays(14);
        options.SlidingExpiration = true;
    });

if (!string.IsNullOrWhiteSpace(googleClientId) && !string.IsNullOrWhiteSpace(googleClientSecret))
{
    authentication.AddGoogle(options =>
    {
        options.ClientId = googleClientId;
        options.ClientSecret = googleClientSecret;
        options.CallbackPath = "/signin-google";
        options.SaveTokens = false;
    });
}
builder.Services.AddHttpClient("Riftcodex", client =>
{
    client.BaseAddress = new Uri("https://api.riftcodex.com/");
    client.DefaultRequestHeaders.Accept.ParseAdd("application/json");
});
builder.Services.AddSingleton(sp =>
{
    var connectionString = builder.Configuration.GetConnectionString("Cards")
        ?? throw new InvalidOperationException("Missing ConnectionStrings:Cards configuration.");

    return new NpgsqlDataSourceBuilder(connectionString).Build();
});
builder.Services.AddSingleton<CardDatabase>();
builder.Services.AddSingleton<AccountDatabase>();
builder.Services.AddSingleton<AccountProductListingDatabase>();
builder.Services.AddSingleton<CardConditionDatabase>();
builder.Services.AddSingleton<OrderDatabase>();
builder.Services.AddHostedService<RiftcodexCardSyncService>();
builder.Services.AddHostedService<AccountService>();
// Learn more about configuring OpenAPI at https://aka.ms/aspnet/openapi
builder.Services.AddOpenApi();

var app = builder.Build();

app.UseDefaultFiles();
app.MapStaticAssets();

// Configure the HTTP request pipeline.
if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

app.UseHttpsRedirection();

app.UseAuthentication();
app.UseAuthorization();

app.MapControllers();

app.MapFallbackToFile("/index.html");

app.Run();
