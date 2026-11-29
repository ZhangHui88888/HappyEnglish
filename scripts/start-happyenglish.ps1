$ErrorActionPreference = 'Stop'

$projectRoot = Split-Path -Parent $PSScriptRoot
$frontendUrl = 'http://localhost:9000'
$apiHealthUrl = 'http://127.0.0.1:8791/api/health'

function Test-Endpoint {
  param([Parameter(Mandatory = $true)][string]$Url)

  try {
    # Vite 冷启动首个请求可能要 5 秒以上，超时不能太短。
    $response = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 15
    return $response.StatusCode -eq 200
  } catch {
    return $false
  }
}

function Test-FrontendReady {
  return Test-Endpoint -Url $frontendUrl
}

function Test-ApiReady {
  return Test-Endpoint -Url $apiHealthUrl
}

function Test-TcpPort {
  param([Parameter(Mandatory = $true)][int]$Port)

  $client = New-Object System.Net.Sockets.TcpClient
  try {
    $async = $client.BeginConnect('127.0.0.1', $Port, $null, $null)
    return $async.AsyncWaitHandle.WaitOne(1000) -and $client.Connected
  } catch {
    return $false
  } finally {
    $client.Close()
  }
}

function Exit-WithError {
  param([Parameter(Mandatory = $true)][string]$Message)

  Write-Host $Message -ForegroundColor Red
  Read-Host '按 Enter 退出'
  exit 1
}

if (-not (Test-Path (Join-Path $projectRoot 'package.json'))) {
  Exit-WithError "未找到 HappyEnglish 项目文件：$projectRoot"
}

if (-not (Get-Command bun -ErrorAction SilentlyContinue)) {
  Exit-WithError '未找到 Bun。请先安装 Bun 并重新点击 HappyEnglish 启动器。'
}

function Test-DockerEngine {
  # Windows PowerShell 5.1 在 Stop 模式下会把原生命令的 stderr 当作终止错误。
  $ErrorActionPreference = 'Continue'
  & docker info *> $null
  return $LASTEXITCODE -eq 0
}

# 依赖服务：PostgreSQL（必需，5433）与 Kokoro 朗读（可选，8880），均由 docker-compose 管理。
if (-not (Test-TcpPort -Port 5433)) {
  $dockerCommand = Get-Command docker -ErrorAction SilentlyContinue
  if (-not $dockerCommand) {
    Exit-WithError '未找到 Docker。请先安装 Docker Desktop 并重新点击 HappyEnglish 启动器。'
  }

  if (-not (Test-DockerEngine)) {
    # docker.exe 位于 <安装目录>\resources\bin\，Docker Desktop.exe 在安装目录根部。
    $dockerDesktopExe = Join-Path (Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $dockerCommand.Source))) 'Docker Desktop.exe'
    if (-not (Test-Path $dockerDesktopExe)) {
      Exit-WithError "Docker 引擎未运行，且未找到 Docker Desktop：$dockerDesktopExe。请手动启动 Docker Desktop 后重试。"
    }

    Write-Host '正在启动 Docker Desktop...'
    Start-Process -FilePath $dockerDesktopExe
    $dockerDeadline = (Get-Date).AddSeconds(180)
    while (-not (Test-DockerEngine)) {
      if ((Get-Date) -gt $dockerDeadline) {
        Exit-WithError 'Docker Desktop 启动超时，请确认它能正常打开后重试。'
      }
      Start-Sleep -Seconds 3
    }
  }

  Write-Host '正在启动数据库容器...'
  Push-Location $projectRoot
  $ErrorActionPreference = 'Continue'
  try {
    & docker compose up -d postgres
    if ($LASTEXITCODE -ne 0) {
      Exit-WithError '数据库容器启动失败，请查看上方 Docker 输出。'
    }
    # 朗读服务依赖 GPU，失败不影响阅读，只提示。
    & docker compose up -d kokoro-tts
    if ($LASTEXITCODE -ne 0) {
      Write-Host 'Kokoro 朗读服务启动失败，朗读功能暂不可用。' -ForegroundColor Yellow
    }
  } finally {
    $ErrorActionPreference = 'Stop'
    Pop-Location
  }

  $dbDeadline = (Get-Date).AddSeconds(60)
  while (-not (Test-TcpPort -Port 5433)) {
    if ((Get-Date) -gt $dbDeadline) {
      Exit-WithError '数据库端口 5433 等待超时，请检查 happyenglish-postgres 容器日志。'
    }
    Start-Sleep -Seconds 1
  }
}

$frontendReady = Test-FrontendReady
$apiReady = Test-ApiReady

if ($frontendReady -xor $apiReady) {
  # 生产服务由同一个进程提供前端和 API；只有一个在运行，说明有别的服务（多半是开发服务）占着端口。
  Exit-WithError '前端（9000）与书库 API（8791）只有一个在运行，端口可能被没关干净的开发服务占用。请关闭对应终端后重试。'
}

if (-not ($frontendReady -and $apiReady)) {
  # 日常使用跑生产构建，不再启动 Vite 开发服务器（冷启动要一两分钟、切页现场编译）。
  # 前端产物过期时 `bun run start` 会先构建（约半分钟）再启动。
  $escapedRoot = $projectRoot.Replace("'", "''")
  $command = "Set-Location -LiteralPath '$escapedRoot'; bun run start"
  Start-Process `
    -FilePath "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe" `
    -ArgumentList @('-NoLogo', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-NoExit', '-Command', $command) `
    -WorkingDirectory $projectRoot
}

Write-Host '正在等待 HappyEnglish 就绪（源码有改动时会先重新构建前端）...'
$deadline = (Get-Date).AddSeconds(300)
do {
  $frontendReady = Test-FrontendReady
  $apiReady = Test-ApiReady
  if ($frontendReady -and $apiReady) { break }
  Start-Sleep -Seconds 1
} while ((Get-Date) -lt $deadline)

if (-not ($frontendReady -and $apiReady)) {
  Exit-WithError 'HappyEnglish 启动超时，请检查新打开的终端窗口中的 Bun 日志。'
}

Start-Process $frontendUrl
