using Npgsql;

namespace League_Trader_Temple.Server.Database
{
    public class AccountDatabase(NpgsqlDataSource dataSource)
    {
        private readonly NpgsqlDataSource dataSource = dataSource ?? throw new ArgumentNullException(nameof(dataSource));

        public async Task EnsureCreatedAsync(CancellationToken cancellationToken = default)
        {
            const string sql = @"
            CREATE TABLE IF NOT EXISTS account(
                id text PRIMARY KEY,
                name text NOT NULL,
                username text NOT NULL UNIQUE,
                email text NOT NULL,
                password_hash text NOT NULL,
                google_subject text UNIQUE,
                created_at timestamp with time zone NOT NULL DEFAULT now()
            );
            ALTER TABLE account ADD COLUMN IF NOT EXISTS google_subject text;
            CREATE UNIQUE INDEX IF NOT EXISTS account_google_subject_idx
                ON account (google_subject)
                WHERE google_subject IS NOT NULL;";

            await using var command = dataSource.CreateCommand(sql);

            await command.ExecuteNonQueryAsync(cancellationToken);
        }
    }
}
