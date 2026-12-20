using Npgsql;

namespace League_Trader_Temple.Server.Database
{
    public class AccountProductListingDatabase(NpgsqlDataSource dataSource)
    {
        private readonly NpgsqlDataSource dataSource = dataSource ?? throw new ArgumentNullException(nameof(dataSource));
        public async Task EnsureCreatedAsync(CancellationToken cancellationToken = default)
        {
            const string sql = @"
				CREATE TABLE IF NOT EXISTS account_product_listing(
                    id text PRIMARY KEY DEFAULT md5(random()::text || clock_timestamp()::text),
                    account_id text NOT NULL REFERENCES account(id),
                    product_id text NOT NULL,
                    card_condition text NOT NULL,
                    price NUMERIC(10, 2) NOT NULL,
                    quantity INTEGER NOT NULL,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    CONSTRAINT account_product_listing_account_product_condition_key
                        UNIQUE (account_id, product_id, card_condition)
                );

                CREATE UNIQUE INDEX IF NOT EXISTS account_product_listing_account_product_condition_idx
                    ON account_product_listing (account_id, product_id, card_condition);

                CREATE INDEX IF NOT EXISTS account_product_listing_available_price_idx
                    ON account_product_listing (product_id, price) WHERE quantity > 0;
			";

            await using var command = dataSource.CreateCommand(sql);
            await command.ExecuteNonQueryAsync(cancellationToken);
        }
    }
}
