namespace League_Trader_Temple.Server
{
    public class AccountProductListing
    {
        public string AccountID { get; set; } = "";
        public string ProductID { get; set; } = "";
        public CardCondition Condition { get; set; } = CardCondition.NearMint;
        public int Quantity { get; set; } = 1;
        public decimal Price { get; set; }
    }
}
