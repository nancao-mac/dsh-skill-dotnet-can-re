# Publish the local repository to GitHub through api.github.com.
#
# The plain github.com host is blocked on some networks while api.github.com is
# reachable, so this uploads the working tree with the Git Data API instead of
# `git push`. It never prints the token and refuses to run without one.
#
#   powershell -NoProfile -ExecutionPolicy Bypass -File tools\publish_to_github.ps1
#
# Token lookup order: $env:GITHUB_TOKEN, then %USERPROFILE%\.github_token.
# Required fine-grained permissions: Contents RW, Issues RW, Metadata R, and
# Administration RW when the repository does not exist yet.

[CmdletBinding()]
param(
    [string]$Owner = 'nancao-mac',
    [string]$Repository = 'dsh-skill-dotnet-can-re',
    [string]$Description = 'Reverse-engineer .NET CAN/UDS OEM tools into frames you can implement, with a sidebar page in the GUI',
    [string]$Branch = 'main',
    [string]$CommitMessage = 'feat: dsh-skill-dotnet-can-re 1.1.0',
    [string]$TokenFile = (Join-Path $env:USERPROFILE '.github_token'),
    [string]$RemoteName = 'origin',
    # Retries per request: keeps a flaky GitHub connection from aborting the upload
    [int]$RetryCount = 5,
    [int]$RetryDelaySeconds = 2,
    # Overridable so the retry path can be tested against a dead endpoint.
    [string]$ApiBase = 'https://api.github.com'
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$api = $ApiBase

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
    Write-Host "  Set `$env:GITHUB_TOKEN, or save the token to $TokenFile."
    exit 2
}

$headers = @{
    Authorization          = "Bearer $token"
    Accept                 = 'application/vnd.github+json'
    'X-GitHub-Api-Version' = '2022-11-28'
    'User-Agent'           = 'dsh-skill-dotnet-can-re-publisher'
}

function Invoke-GitHub {
    param(
        [string]$Method,
        [string]$Path,
        $Body
    )
    $arguments = @{
        Method  = $Method
        Uri     = "$api$Path"
        Headers = $headers
    }
    if ($null -ne $Body) {
        $arguments['Body'] = ($Body | ConvertTo-Json -Depth 20 -Compress)
        $arguments['ContentType'] = 'application/json; charset=utf-8'
    }
    # GitHub 连接不稳定：每个请求单独重试，只重试临时性失败（网络异常、
    # 5xx、408、429），4xx 立即失败以免掩盖权限或参数错误。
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
                Write-Host ("  {0} {1} 失败（{2}），{3:N0}s 后重试 {4}/{5}" -f $Method, $Path, $why, $wait, $attempt, ($RetryCount - 1)) -ForegroundColor Yellow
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

# 1) identity
$me = Invoke-GitHub -Method GET -Path '/user'
Write-Host ("authenticated as {0} (id {1})" -f $me.login, $me.id)

# 2) repository
$repoExists = $true
try {
    $repo = Invoke-GitHub -Method GET -Path "/repos/$Owner/$Repository"
    Write-Host ("repository exists: {0} (default branch {1})" -f $repo.full_name, $repo.default_branch)
} catch {
    $repoExists = $false
}

if (-not $repoExists) {
    Write-Host 'creating repository...'
    try {
        $repo = Invoke-GitHub -Method POST -Path '/user/repos' -Body @{
            name        = $Repository
            description = $Description
            private     = $false
            has_issues  = $true
            has_wiki    = $false
            auto_init   = $false
        }
        Write-Host ("created {0}" -f $repo.full_name)
        Start-Sleep -Seconds 2
    } catch {
        Write-Host ''
        Write-Host 'Cannot create the repository with this token (403).' -ForegroundColor Yellow
        Write-Host 'Two ways forward, then run this script again:' -ForegroundColor Yellow
        Write-Host '  1) Create it by hand: https://github.com/new  -> name'
        Write-Host "     $Repository , Public, and leave README/.gitignore/license unchecked."
        Write-Host '  2) Or edit the token: Settings -> Developer settings -> Fine-grained tokens'
        Write-Host '     -> this token -> Repository permissions -> Administration: Read and write,'
        Write-Host '     with Repository access set to All repositories.'
        exit 3
    }
}

# 3) one commit with the whole working tree
$root = (git rev-parse --show-toplevel).Trim()
Push-Location $root
try {
    $files = @(git ls-files)
    Write-Host ("uploading {0} files from {1}" -f $files.Count, $root)

    # An empty repository has no Git objects, so the Git Data API answers 409 to
    # every blob request. Seed one commit through the Contents API first; after
    # that the object database exists and the rest goes in as a single commit.
    $headSha = $null
    try {
        $reference = Invoke-GitHub -Method GET -Path "/repos/$Owner/$Repository/git/ref/heads/$Branch"
        $headSha = $reference.object.sha
        Write-Host ("existing head {0}" -f $headSha)
    } catch {
        $seedRelative = '.gitignore'
        if ($files -notcontains $seedRelative) { $seedRelative = $files[0] }
        $seedPath = Join-Path $root ($seedRelative -replace '/', '\')
        Write-Host "empty repository; seeding $seedRelative through the Contents API"
        $seed = Invoke-GitHub -Method PUT -Path "/repos/$Owner/$Repository/contents/$seedRelative" -Body @{
            message = "chore: seed repository"
            content = [Convert]::ToBase64String([System.IO.File]::ReadAllBytes($seedPath))
            branch  = $Branch
        }
        $headSha = $seed.commit.sha
        Write-Host ("seed commit {0}" -f $headSha)
    }

    $entries = New-Object System.Collections.ArrayList
    foreach ($relative in $files) {
        $full = Join-Path $root ($relative -replace '/', '\')
        $bytes = [System.IO.File]::ReadAllBytes($full)
        $base64 = [Convert]::ToBase64String($bytes)
        $blob = try {
            Invoke-GitHub -Method POST -Path "/repos/$Owner/$Repository/git/blobs" -Body @{
                content  = $base64
                encoding = 'base64'
            }
        } catch {
            Write-Host ''
            Write-Host 'Cannot upload files. The token needs Contents: Read and write' -ForegroundColor Yellow
            Write-Host "and Repository access must include $Owner/$Repository." -ForegroundColor Yellow
            Write-Host 'Settings -> Developer settings -> Fine-grained tokens -> this token.' -ForegroundColor Yellow
            Write-Host 'Re-running this script after fixing the permission resumes the upload.' -ForegroundColor Yellow
            exit 4
        }
        [void]$entries.Add(@{
            path = $relative
            mode = '100644'
            type = 'blob'
            sha  = $blob.sha
        })
        Write-Host ("  blob {0}" -f $relative)
    }

    $tree = Invoke-GitHub -Method POST -Path "/repos/$Owner/$Repository/git/trees" -Body @{
        tree = $entries
    }
    Write-Host ("tree {0}" -f $tree.sha)

    $commitBody = @{ message = $CommitMessage; tree = $tree.sha }
    if ($headSha) { $commitBody['parents'] = @($headSha) }
    $commit = Invoke-GitHub -Method POST -Path "/repos/$Owner/$Repository/git/commits" -Body $commitBody
    Write-Host ("commit {0}" -f $commit.sha)

    if ($headSha) {
        [void](Invoke-GitHub -Method PATCH -Path "/repos/$Owner/$Repository/git/refs/heads/$Branch" -Body @{
            sha   = $commit.sha
            force = $true
        })
    } else {
        [void](Invoke-GitHub -Method POST -Path "/repos/$Owner/$Repository/git/refs" -Body @{
            ref = "refs/heads/$Branch"
            sha = $commit.sha
        })
    }
    Write-Host ("branch {0} now points at {1}" -f $Branch, $commit.sha)

    # 4) read back and compare
    $remoteTree = Invoke-GitHub -Method GET -Path "/repos/$Owner/$Repository/git/trees/$Branch`?recursive=1"
    $remotePaths = @($remoteTree.tree | Where-Object { $_.type -eq 'blob' } | ForEach-Object { $_.path })
    Write-Host ("remote blobs: {0}" -f $remotePaths.Count)

    $missing = @($files | Where-Object { $remotePaths -notcontains $_ })
    $extra = @($remotePaths | Where-Object { $files -notcontains $_ })
    if ($missing.Count -eq 0 -and $extra.Count -eq 0) {
        Write-Host 'MATCH: remote file list equals the local tracked files.' -ForegroundColor Green
    } else {
        Write-Host ("MISMATCH: missing={0} extra={1}" -f ($missing -join ', '), ($extra -join ', ')) -ForegroundColor Yellow
    }
    Write-Host ("repo url: {0}" -f $repo.html_url)
} finally {
    Pop-Location
}

Write-Host ''
Write-Host "next: point the remote at SSH so later pushes skip the blocked HTTPS host"
Write-Host "  git remote set-url $RemoteName git@github.com:$Owner/$Repository.git"
