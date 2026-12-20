param([string]$Vao = '', [long]$Hwnd = 0)
# Liệt kê mọi tab của Windows Terminal (chỉ đọc). Có -Vao "tên tab" -Hwnd N thì chọn tab đó và đưa cửa sổ lên (Sếp bấm "Vào").
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
Add-Type @'
using System; using System.Runtime.InteropServices;
public class W { [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
 [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int c);
 [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h); }
'@
$root = [System.Windows.Automation.AutomationElement]::RootElement
$tw = New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::ClassNameProperty, 'CASCADIA_HOSTING_WINDOW_CLASS')
$tabCond = New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::ControlTypeProperty, [System.Windows.Automation.ControlType]::TabItem)
$out = @()
foreach ($w in $root.FindAll([System.Windows.Automation.TreeScope]::Children, $tw)) {
  $h = [int64]$w.Current.NativeWindowHandle
  foreach ($t in $w.FindAll([System.Windows.Automation.TreeScope]::Descendants, $tabCond)) {
    $sel = $false
    try { $sel = $t.GetCurrentPattern([System.Windows.Automation.SelectionItemPattern]::Pattern).Current.IsSelected } catch {}
    $n = $t.Current.Name
    if ($Vao -ne '' -and $h -eq $Hwnd -and (($n -replace '^[^\p{L}\p{N}]+','').Trim() -eq ($Vao -replace '^[^\p{L}\p{N}]+','').Trim())) {
      $t.GetCurrentPattern([System.Windows.Automation.SelectionItemPattern]::Pattern).Select()
      $p = [IntPtr]$h
      if ([W]::IsIconic($p)) { [W]::ShowWindow($p, 9) | Out-Null }
      [W]::SetForegroundWindow($p) | Out-Null
      Write-Output '{"ok":true}'; exit 0
    }
    $out += [pscustomobject]@{ hwnd = $h; tab = $n; chon = $sel }
  }
}
if ($Vao -ne '') { Write-Output '{"ok":false}'; exit 1 }
ConvertTo-Json -InputObject @($out) -Compress
