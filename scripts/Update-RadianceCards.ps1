param([string]$OutputPath = (Join-Path $PSScriptRoot '../League_Trader_Temple.Server/cards.json'))

$ErrorActionPreference = 'Stop'
$source = 'https://raw.githubusercontent.com/Dystorted888/riftbound-card-data/main/data/cards.json'
$dataset = Invoke-RestMethod $source
$radiance = @($dataset.cards | Where-Object { $_.set.id -eq 'RAD' })
if (!$radiance.Count -or @($radiance | Select-Object -ExpandProperty id -Unique).Count -ne $radiance.Count) {
    throw 'Radiance data is empty or contains duplicate IDs.'
}
$existing = @(Get-Content $OutputPath -Raw | ConvertFrom-Json)
$bans = @{}
foreach ($card in $existing) { $bans[$card.id] = [bool]$card.is_banned }
$mapped = foreach ($card in $radiance) {
    @{
        id = $card.id
        card_code = $card.public_code
        name = $card.display_name
        set_id = 'RAD'
        collector_number = $card.collector_number
        rarity = $card.rarity
        faction = (@($card.domains) -join ', ')
        type = $card.type
        orientation = $card.orientation
        stats = @{ energy = $card.attributes.energy; might = $card.attributes.might; power = $card.attributes.power }
        image = $card.image.url
        image_thumb = @{ small = $card.image.url; medium = $card.image.url; large = $card.image.url }
        image_blur_data_url = ''
        is_banned = [bool]$bans[$card.id]
    }
}
$combined = @($existing | Where-Object { $_.set_id -ne 'RAD' }) + @($mapped)
if (@($combined | Select-Object -ExpandProperty id -Unique).Count -ne $combined.Count) { throw 'Duplicate card IDs.' }
$json = ConvertTo-Json -InputObject $combined -Depth 12
[System.IO.File]::WriteAllText([System.IO.Path]::GetFullPath($OutputPath), $json, [System.Text.UTF8Encoding]::new($false))
Write-Host "Imported $($mapped.Count) Radiance cards."
