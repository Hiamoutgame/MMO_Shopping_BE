$file = "F:\Coding\Project\MMO_Shopping\MMO_Shopping_BE\src\modules\buff-tuong-tac\dto\campaign.dto.ts"
$content = Get-Content $file -Raw

# Replace all old names
$content = $content -replace 'ParticipantStatus', 'RequestStatus'
$content = $content -replace 'participant-status\.enum', 'request-status.enum'
$content = $content -replace 'targetQuantity', 'maxQuantityPerOrder'
$content = $content -replace "description: 'Mã mời của khách trong game'", "description: 'Username hoặc URL TikTok cần buff'"
$content = $content -replace 'inviteCode', 'tiktokTarget'
$content = $content -replace 'MaxLength\(100\)', 'MaxLength(200)'
$content = $content -replace "description: 'Số tài khoản hỗ trợ cho mã mời này'", "description: 'Số lượt buff yêu cầu'"

# Add BuffType import if not present
if ($content -notmatch 'import.*BuffType') {
    $content = $content -replace "(import.*RequestStatus.*\r?\n)", "`$1import { BuffType } from '../enums/buff-type.enum';`n"
}

# Add buffType field to CreateCampaignDto before maxQuantityPerOrder
$content = $content -replace "(@ApiProperty\(\)\s+@RawValue\(\)\s+@IsInt\(\)\s+@Min\(1\)\s+maxQuantityPerOrder)", "@ApiProperty({ enum: BuffType })`n  @IsEnum(BuffType)`n  buffType!: BuffType;`n`n  @ApiProperty({ description: 'Số lượng tối đa mỗi request' })`n  @RawValue()`n  @IsInt()`n  @Min(1)`n  maxQuantityPerOrder"

# Add buffType to UpdateCampaignDto
$content = $content -replace "(@ApiPropertyOptional\(\)\s+@IsOptional\(\)\s+@RawValue\(\)\s+@IsInt\(\)\s+@Min\(1\)\s+maxQuantityPerOrder)", "@ApiPropertyOptional({ enum: BuffType })`n  @IsOptional()`n  @IsEnum(BuffType)`n  buffType?: BuffType;`n`n  @ApiPropertyOptional()`n  @IsOptional()`n  @RawValue()`n  @IsInt()`n  @Min(1)`n  maxQuantityPerOrder"

$content | Set-Content $file -NoNewline
Write-Host "✅ Fixed DTOs"
