param([string]$OutputPath = (Join-Path $PSScriptRoot '../League_Trader_Temple.Server/cards.json'))

$ErrorActionPreference = 'Stop'
$previousBans = @{}
$previousTokens = @()
$previousRadiance = @()
if (Test-Path $OutputPath) {
    foreach ($card in (Get-Content $OutputPath -Raw | ConvertFrom-Json)) {
        $previousBans[$card.id] = [bool]$card.is_banned
        if ($card.id -match '^unl-t\d+$') { $previousTokens += $card }
        if ($card.set_id -eq 'RAD') { $previousRadiance += $card }
    }
}
$baseUrl = 'https://api.riftcodex.com/cards'
$cards = [System.Collections.Generic.List[object]]::new()
$page = 1
do {
    $response = Invoke-RestMethod "$baseUrl`?size=100&page=$page&sort=public_code"
    if ($page -eq 1) { $expected = [int]$response.total; $pages = [int]$response.pages }
    if ($response.total -ne $expected -or !$response.items) { throw 'Catalog changed or returned an empty page. Retry the import.' }
    foreach ($card in $response.items) { $cards.Add($card) }
    Write-Host "Downloaded page $page of $pages"
    $page++
} while ($page -le $pages)

if ($cards.Count -ne $expected -or @($cards | Select-Object -ExpandProperty id -Unique).Count -ne $expected) {
    throw 'Catalog count or unique IDs did not match the API total. Retry the import.'
}

$riftboundIds = @{}
foreach ($card in $cards) {
    $key = ([string]$card.riftbound_id).ToLowerInvariant()
    if ($key) { $riftboundIds[$key] = 1 + [int]$riftboundIds[$key] }
}
$normalized = foreach ($card in $cards) {
    $key = ([string]$card.riftbound_id).ToLowerInvariant()
    $id = if ($key -and $riftboundIds[$key] -eq 1) { $key -replace '\*', '-star' } else { [string]$card.id }
    @{
        id = $id
        name = $card.name
        set_id = $card.set.set_id
        collector_number = $card.collector_number
        rarity = $card.classification.rarity
        faction = (@($card.classification.domain) -join ', ')
        type = $card.classification.type
        orientation = $card.orientation
        stats = @{ energy = $card.attributes.energy; might = $card.attributes.might; power = $card.attributes.power }
        image = $card.media.image_url
        image_thumb = @{ small = $card.media.image_url; medium = $card.media.image_url; large = $card.media.image_url }
        image_blur_data_url = ''
        is_banned = [bool]$previousBans[$id]
    }
}
$normalized = @($normalized | Where-Object { !$previousRadiance.Count -or $_.set_id -ne 'RAD' })
$normalized += @($previousRadiance) + @($previousTokens | Where-Object { $_.id -notin $normalized.id })
if (@($normalized | ForEach-Object { $_.id } | Select-Object -Unique).Count -ne $normalized.Count) { throw 'Duplicate normalized IDs.' }
$json = ConvertTo-Json -InputObject @($normalized) -Depth 12
[System.IO.File]::WriteAllText([System.IO.Path]::GetFullPath($OutputPath), $json, [System.Text.UTF8Encoding]::new($false))
Write-Host "Wrote $($normalized.Count) cards to $OutputPath ($expected from Riftcodex)"
