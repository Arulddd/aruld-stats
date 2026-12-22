; One-click Windows installer. Built with: makensis -DVERSION=x -DSRC=<built app> -DOUT=<file> installer.nsi
Unicode true
SetCompressor zlib
!include MUI2.nsh
!include LogicLib.nsh
Name "Aruld Stats"
OutFile "${OUT}"
InstallDir "$LOCALAPPDATA\Programs\Aruld Stats"
RequestExecutionLevel user
VIProductVersion "${VERSION}.0"
VIAddVersionKey ProductName "Aruld Stats"
VIAddVersionKey FileDescription "Aruld Stats installer"
VIAddVersionKey CompanyName "Aruld"
VIAddVersionKey LegalCopyright "Aruld"
VIAddVersionKey FileVersion "${VERSION}"
!define MUI_ICON "app-icon.ico"
!define MUI_UNICON "app-icon.ico"
!define MUI_FINISHPAGE_RUN "$INSTDIR\Aruld Stats.exe"
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
!define REG "Software\Microsoft\Windows\CurrentVersion\Uninstall\Aruld Stats"
Section
  nsExec::Exec 'taskkill /f /t /im "Aruld Stats.exe"'
  Pop $0
  Sleep 800
  RMDir /r "$INSTDIR\resources"
  SetOutPath "$INSTDIR"
  File /r "${SRC}\*"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortcut "$DESKTOP\Aruld Stats.lnk" "$INSTDIR\Aruld Stats.exe"
  CreateShortcut "$SMPROGRAMS\Aruld Stats.lnk" "$INSTDIR\Aruld Stats.exe"
  WriteRegStr HKCU "${REG}" DisplayName "Aruld Stats"
  WriteRegStr HKCU "${REG}" DisplayVersion "${VERSION}"
  WriteRegStr HKCU "${REG}" Publisher "Aruld"
  WriteRegStr HKCU "${REG}" DisplayIcon "$INSTDIR\Aruld Stats.exe"
  WriteRegStr HKCU "${REG}" UninstallString '"$INSTDIR\Uninstall.exe"'
  WriteRegDWORD HKCU "${REG}" NoModify 1
  WriteRegDWORD HKCU "${REG}" NoRepair 1
SectionEnd
; Saved matches live in the AruldStats folder and are left alone.
Section Uninstall
  nsExec::Exec 'taskkill /f /t /im "Aruld Stats.exe"'
  Pop $0
  Sleep 800
  ${If} ${FileExists} "$INSTDIR\Aruld Stats.exe"
    RMDir /r "$INSTDIR"
  ${EndIf}
  Delete "$DESKTOP\Aruld Stats.lnk"
  Delete "$SMPROGRAMS\Aruld Stats.lnk"
  DeleteRegKey HKCU "${REG}"
SectionEnd
