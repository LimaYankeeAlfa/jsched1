$ErrorActionPreference = 'Stop'
$items = @([Console]::In.ReadToEnd() | ConvertFrom-Json | ForEach-Object { $_ })
[Windows.UI.Notifications.ToastNotificationManager,Windows.UI.Notifications,ContentType=WindowsRuntime] > $null
[Windows.UI.Notifications.ScheduledToastNotification,Windows.UI.Notifications,ContentType=WindowsRuntime] > $null
[Windows.Data.Xml.Dom.XmlDocument,Windows.Data.Xml.Dom.XmlDocument,ContentType=WindowsRuntime] > $null
$notifier = [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('ph.jsched.teacher.desktop')
$wanted = @{}
foreach ($item in $items) { if ($null -ne $item) { $wanted[$item.signature] = $item } }
foreach ($existing in $notifier.GetScheduledToastNotifications()) {
    if ($existing.Group -ne 'jsched') { continue }
    if ($wanted.ContainsKey($existing.Tag)) { $wanted.Remove($existing.Tag) }
    else { $notifier.RemoveFromSchedule($existing) }
}
foreach ($item in $wanted.Values) {
    $at = [DateTimeOffset]::FromUnixTimeMilliseconds([long]$item.at)
    if ($at -le [DateTimeOffset]::Now) { continue }
    $title = [Security.SecurityElement]::Escape([string]$item.title)
    $body = [Security.SecurityElement]::Escape([string]$item.body)
    $uri = [Security.SecurityElement]::Escape([string]$item.uri)
    $xml = [Windows.Data.Xml.Dom.XmlDocument]::new()
    $xml.LoadXml("<toast scenario='reminder' activationType='protocol' launch='$uri'><visual><binding template='ToastGeneric'><text>$title</text><text>$body</text></binding></visual><actions><input id='delay' type='selection' defaultInput='5'><selection id='5' content='5 minutes'/></input><action content='Open planner' activationType='protocol' arguments='$uri'/><action content='Snooze' activationType='system' arguments='snooze' hint-inputId='delay'/></actions></toast>")
    $toast = [Windows.UI.Notifications.ScheduledToastNotification]::new($xml,$at)
    $toast.Group = 'jsched'
    $toast.Tag = $item.signature
    $notifier.AddToSchedule($toast)
}
