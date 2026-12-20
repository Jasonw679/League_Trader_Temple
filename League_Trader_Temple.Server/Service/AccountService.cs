using League_Trader_Temple.Server.Database;

namespace League_Trader_Temple.Server.Service
{
    public class AccountService(
        AccountDatabase accountDatabase,
        AccountProductListingDatabase accountProductListingDatabase,
        OrderDatabase orderDatabase) : IHostedService
    {
        private readonly AccountDatabase accountDatabase = accountDatabase;
        private readonly AccountProductListingDatabase accountProductListingDatabase = accountProductListingDatabase;
        public async Task StartAsync(CancellationToken cancellationToken)
        {
            await accountDatabase.EnsureCreatedAsync(cancellationToken);
            await accountProductListingDatabase.EnsureCreatedAsync(cancellationToken);
            await orderDatabase.EnsureCreatedAsync(cancellationToken);
        }
        public Task StopAsync(CancellationToken cancellationToken)
        {
            return Task.CompletedTask;
        }
    }
}
