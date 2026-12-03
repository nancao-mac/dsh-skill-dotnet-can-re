# Register this machine's SSH public key on GitHub through api.github.com.
#
# Needs a CLASSIC personal access token with the `admin:public_key` scope:
# fine-grained tokens cannot manage account-level SSH keys at all, so that scope
# only exists on classic tokens.
#
#   powershell -NoProfile -ExecutionPolicy Bypass -File tools\register_ssh_key.ps1
#
# Token lookup order: $env:GITHUB_TOKEN, then %USERPROFILE%\.github_token.
# The token is never printed; delete the file afterwards.

[CmdletBinding()]
param(
    [string]$KeyPath = (Join-Path $env:USERPROFILE '.ssh\id_ed25519.pub'),
    [string]$Title = 'work-pc-dsh',
    [string]$TokenFile = (Join-Path $env:USERPROFILE '.github_token'),
    [int]$RetryCount = 5,
    [int]$RetryDelaySeconds = 2,
    [string]$ApiBase = 'https://api.github.com'
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

function Get-Token {
    if ($env:GITHUB_TOKEN -and $env:GITHUB_TOKEN.Trim().Length -gt 0) {
        return $env:GITHUB_TOKEN.Trim()
    }
    if (Test-Path $TokenFile) {
        return (Get-Content $TokenFile -Raw).Trim()
    }
    return ''
}

$token = Get-Token
if ($token.Length -eq 0) {
    Write-Host 'STOP: no GitHub token found.' -ForegroundColor Yellow
    Write-Host "  Set `$env:GITHUB_TOKEN, or save a classic token to $TokenFile."
    exit 2
}
if ($token -notmatch '^ghp_') {
    Write-Host 'WARNING: this does not look like a classic token (expected ghp_...).' -ForegroundColor Yellow
    Write-Host '  Fine-grained tokens cannot manage SSH keys; use a classic token with admin:public_key.' -ForegroundColor Yellow
}

if (-not (Test-Path $KeyPath)) {
    Write-Host "STOP: public key not found at $KeyPath" -ForegroundColor Yellow
    exit 2
}
$publicKey = (Get-Content $KeyPath -Raw).Trim()

$headers = @{
    Authorization          = "Bearer $token"
    Accept                 = 'application/vnd.github+json'
    'X-GitHub-Api-Version' = '2022-11-28'
    'User-Agent'           = 'dsh-ssh-key-setup'
}

function Invoke-GitHub {
    param([string]$Method, [string]$Path, $Body)

    $arguments = @{ Method = $Method; Uri = "$ApiBase$Path"; Headers = $headers }
    if ($null -ne $Body) {
        $arguments['Body'] = ($Body | ConvertTo-Json -Depth 10 -Compress)
        $arguments['ContentType'] = 'application/json; charset=utf-8'
    }

    $attempt = 0
    while ($true) {
        $attempt += 1
        try {
            return Invoke-RestMethod @arguments
        } catch {
            $status = $null
            if ($_.Exception.Response) { $status = [int]$_.Exception.Response.StatusCode }
            $retryable = ($null -eq $status) -or ($status -ge 500) -or ($status -eq 408) -or ($status -eq 429)
            if ($retryable -and $attempt -lt $RetryCount) {
                $wait = [Math]::Min(30, $RetryDelaySeconds * [Math]::Pow(2, $attempt - 1))
                $why = if ($status) { "HTTP $status" } else { $_.Exception.Message }
                Write-Host ("  {0} {1} failed ({2}); retrying in {3:N0}s ({4}/{5})" -f $Method, $Path, $why, $wait, $attempt, ($RetryCount - 1)) -ForegroundColor Yellow
                Start-Sleep -Seconds $wait
                continue
            }
            $detail = ''
            try {
                $reader = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream())
                $detail = $reader.ReadToEnd()
                $reader.Close()
            } catch { }
            Write-Host ("  {0} {1} -> HTTP {2} {3}" -f $Method, $Path, $status, $detail) -ForegroundColor Red
            throw
        }
    }
}

$me = Invoke-GitHub -Method GET -Path '/user'
Write-Host ("authenticated as {0}" -f $me.login)

# Already registered? Compare the key body rather than the whole line, so a
# different comment on the same key is still recognised as the same key.
$existing = @(Invoke-GitHub -Method GET -Path '/user/keys')
$fingerprint = ($publicKey -split '\s+')[0..1] -join ' '
$match = $existing | Where-Object { ($_.key -split '\s+')[0..1] -join ' ' -eq $fingerprint }

if ($match) {
    Write-Host ("key already registered: id={0} title={1}" -f $match.id, $match.title) -ForegroundColor Green
} else {
    Write-Host 'registering SSH key...'
    try {
        $created = Invoke-GitHub -Method POST -Path '/user/keys' -Body @{ title = $Title; key = $publicKey }
        Write-Host ("registered: id={0} title={1}" -f $created.id, $created.title) -ForegroundColor Green
    } catch {
        Write-Host ''
        Write-Host 'Cannot register the SSH key. The classic token needs the admin:public_key scope.' -ForegroundColor Yellow
        Write-Host 'Settings -> Developer settings -> Tokens (classic) -> this token -> check admin:public_key.' -ForegroundColor Yellow
        exit 4
    }
}

Write-Host ''
Write-Host 'verify from this machine:'
Write-Host '  ssh -T git@github.com'
