; Installer hooks (bundle.windows.nsis.installerHooks in tauri.conf.json).
;
; The app was called "Card Games" up to 0.x and is now "Grand Deck". Windows keys an
; install on its product name, so a Grand Deck installer would not see a Card Games
; install and the two would sit side by side. Before installing, this quietly runs the
; old Card Games uninstaller. It keeps the app data (settings, stats, saves and decks
; live under %LOCALAPPDATA%\com.cardgames.app, which both names share), and removes
; the old program files and the old Start menu and desktop shortcuts.

!macro NSIS_HOOK_PREINSTALL
  ReadRegStr $R9 HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Card Games" "InstallLocation"
  ${If} $R9 != ""
    ; InstallLocation is stored with quotes around it.
    StrCpy $R8 $R9 1
    ${If} $R8 == '"'
      StrCpy $R9 $R9 -1 1
    ${EndIf}
    ${If} ${FileExists} "$R9\uninstall.exe"
      DetailPrint "Removing the old Card Games install from $R9 (your games and settings are kept)"
      ; /S: silent, which keeps the app data. _?= makes ExecWait wait for it to finish.
      ExecWait '"$R9\uninstall.exe" /S _?=$R9'
      Delete "$R9\uninstall.exe"
      RMDir "$R9"
    ${EndIf}
    DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Card Games"
  ${EndIf}
!macroend
