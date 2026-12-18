using Npgsql;

namespace League_Trader_Temple.Server.Database
{
	public class CardConditionDatabase(NpgsqlDataSource dataSource)
    {
		private readonly NpgsqlDataSource dataSource = dataSource ?? throw new ArgumentNullException(nameof(dataSource));
		public async Task EnsureCreatedAsync(CancellationToken cancellationToken = default)
		{
            const string sql = @"
				CREATE TABLE IF NOT EXISTS card_condition(
					id SERIAL PRIMARY KEY,
					name TEXT NOT NULL UNIQUE
				)
				INSERT INTO card_condition (name) VALUES ('NearMint')
				INSERT INTO card_condition (name) VALUES ('LightlyPlayed')
				INSERT INTO card_condition (name) VALUES ('ModeratelyPlayed')
				INSERT INTO card_condition (name) VALUES ('HeavilyPlayed')
				INSERT INTO card_condition (name) VALUES ('Damaged')
			";

            await using var command = dataSource.CreateCommand(sql);
            await command.ExecuteNonQueryAsync(cancellationToken);
        }
	}
}
