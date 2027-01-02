; One-click Windows installer. Built with: makensis -DVERSION=x -DSRC=<built app> -DOUT=<file> installer.nsi
Unicode true
SetCompressor zlib
!include MUI2.nsh
!include LogicLib.nsh
Name "Stat Fiend"
OutFile "${OUT}"
InstallDir "$LOCALAPPDATA\Programs\Stat Fiend"
RequestExecutionLevel user
VIProductVersion "${VERSION}.0"
VIAddVersionKey ProductName "Stat Fiend"
VIAddVersionKey FileDescription "Stat Fiend installer"
VIAddVersionKey CompanyName "Aruld"
VIAddVersionKey LegalCopyright "Aruld"
VIAddVersionKey FileVersion "${VERSION}"
!define MUI_ICON "stat-fiend-icon.ico"
!define MUI_UNICON "stat-fiend-icon.ico"
!define MUI_FINISHPAGE_RUN "$INSTDIR\Stat Fiend.exe"
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
!define REG "Software\Microsoft\Windows\CurrentVersion\Uninstall\Stat Fiend"
Var OLD
Section
  StrCpy $OLD "$LOCALAPPDATA\Programs\Aruld Stats"
  nsExec::Exec 'taskkill /f /t /im "Stat Fiend.exe"'
  Pop $0
  nsExec::Exec 'taskkill /f /t /im "Aruld Stats.exe"'
  Pop $0
  Sleep 800
  ; A copy made for one player keeps their name, whichever name the app had.
  InitPluginsDir
  CopyFiles /SILENT "$OLD\resources\app\edition.json" "$PLUGINSDIR\edition.json"
  ${If} ${FileExists} "$INSTDIR\resources\app\edition.json"
    CopyFiles /SILENT "$INSTDIR\resources\app\edition.json" "$PLUGINSDIR\edition.json"
  ${EndIf}
  RMDir /r "$INSTDIR\resources"
  SetOutPath "$INSTDIR"
  File /r "${SRC}\*"
  ${If} ${FileExists} "$PLUGINSDIR\edition.json"
    CopyFiles /SILENT "$PLUGINSDIR\edition.json" "$INSTDIR\resources\app\edition.json"
  ${EndIf}
  ; The app used to be called Aruld Stats. Remove that copy.
  ${If} ${FileExists} "$OLD\Aruld Stats.exe"
    RMDir /r "$OLD"
  ${EndIf}
  Delete "$DESKTOP\Aruld Stats.lnk"
  Delete "$SMPROGRAMS\Aruld Stats.lnk"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Aruld Stats"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortcut "$DESKTOP\Stat Fiend.lnk" "$INSTDIR\Stat Fiend.exe"
  CreateShortcut "$SMPROGRAMS\Stat Fiend.lnk" "$INSTDIR\Stat Fiend.exe"
  WriteRegStr HKCU "${REG}" DisplayName "Stat Fiend"
  WriteRegStr HKCU "${REG}" DisplayVersion "${VERSION}"
  WriteRegStr HKCU "${REG}" Publisher "Aruld"
  WriteRegStr HKCU "${REG}" DisplayIcon "$INSTDIR\Stat Fiend.exe"
  WriteRegStr HKCU "${REG}" UninstallString '"$INSTDIR\Uninstall.exe"'
  WriteRegDWORD HKCU "${REG}" NoModify 1
  WriteRegDWORD HKCU "${REG}" NoRepair 1
SectionEnd
; Saved matches live in the AruldStats folder and are left alone.
Section Uninstall
  nsExec::Exec 'taskkill /f /t /im "Stat Fiend.exe"'
  Pop $0
  Sleep 800
  ${If} ${FileExists} "$INSTDIR\Stat Fiend.exe"
    RMDir /r "$INSTDIR"
  ${EndIf}
  Delete "$DESKTOP\Stat Fiend.lnk"
  Delete "$SMPROGRAMS\Stat Fiend.lnk"
  DeleteRegKey HKCU "${REG}"
SectionEnd
