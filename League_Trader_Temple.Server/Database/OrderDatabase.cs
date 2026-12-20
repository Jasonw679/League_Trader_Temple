using Npgsql;
using System;

public class OrderDatabase(NpgsqlDataSource dataSource)
{
    private readonly NpgsqlDataSource dataSource = dataSource ?? throw new ArgumentNullException(nameof(dataSource));
    public async Task EnsureCreatedAsync(CancellationToken cancellationToken = default)
    {
        const string sql = """
                CREATE TABLE IF NOT EXISTS "order" (
                    id text PRIMARY KEY,
                    buyer_id text NOT NULL REFERENCES account(id),
                    total numeric(14, 2) NOT NULL,
                    created_at timestamptz NOT NULL DEFAULT now()
                );
                CREATE TABLE IF NOT EXISTS order_item(
                    order_id text NOT NULL REFERENCES "order"(id),
                    listing_id text NOT NULL,
                    product_id text NOT NULL,
                    seller_id text NOT NULL,
                    card_condition text NOT NULL,
                    quantity integer NOT NULL,
                    price numeric(10, 2) NOT NULL,
                    PRIMARY KEY (order_id, listing_id)
                );
            """;

        await using var command = dataSource.CreateCommand(sql);
        await command.ExecuteNonQueryAsync(cancellationToken);
    }
}
