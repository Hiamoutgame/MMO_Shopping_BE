$file = "F:\Coding\Project\MMO_Shopping\MMO_Shopping_BE\src\modules\buff-tuong-tac\services\buff-tuong-tac.service.ts"
$content = Get-Content $file -Raw

# Fix entity field names
$content = $content -replace '\btargetHash\b', 'targetAccountHash'
$content = $content -replace 'tiktokTargetMasked', 'targetMasked'
$content = $content -replace 'request\.quantity', 'request.requestedQuantity'
$content = $content -replace "'quantity'", "'requestedQuantity'"

$content | Set-Content $file -NoNewline
Write-Host "✅ Fixed service entity field names"
