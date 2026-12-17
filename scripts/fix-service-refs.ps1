$file = "F:\Coding\Project\MMO_Shopping\MMO_Shopping_BE\src\modules\buff-tuong-tac\services\buff-tuong-tac.service.ts"
$content = Get-Content $file -Raw

# Replace all old names with new ones
$content = $content -replace 'participantRepo', 'requestRepo'
$content = $content -replace 'BuffParticipant', 'BuffRequest'
$content = $content -replace 'ParticipantStatus', 'RequestStatus'
$content = $content -replace 'ParticipantView', 'RequestView'
$content = $content -replace 'OPEN_PARTICIPANT_STATUSES', 'OPEN_REQUEST_STATUSES'
$content = $content -replace 'participant-status\.enum', 'request-status.enum'
$content = $content -replace '\bparticipant\b', 'request'
$content = $content -replace 'CampaignParticipantView', 'CampaignRequestView'
$content = $content -replace 'toParticipantView', 'toRequestView'
$content = $content -replace 'assertCodeNotOpen', 'assertTargetNotOpen'
$content = $content -replace 'codeAlreadyOpen', 'targetAlreadyOpen'
$content = $content -replace 'codeHash', 'targetHash'
$content = $content -replace 'inviteCode', 'tiktokTarget'
$content = $content -replace 'encryptedCode', 'encryptedTarget'

# Save
$content | Set-Content $file -NoNewline
Write-Host "✅ Replaced all old references in service file"
