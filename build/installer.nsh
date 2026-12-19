; Apex Client installer - dark theme + upgrade cleanup.
; Nothing here touches %APPDATA%\.minecraft, a mods folder, or a game instance.

!include "LogicLib.nsh"

!macro customInit
  SetCtlColors "" 0xE8F0EC 0x0D1119
!macroend

!macro customInstall
  Call ApexCleanOld
!macroend

!macro customUnInstall
!macroend

!ifndef BUILD_UNINSTALLER
Function ApexCleanOld
  StrCpy $R9 0   ; set to 1 when an older copy was removed

  ; ---- 1. older Apex Client installs found in the registry --------------
  StrCpy $R0 0
  ${Do}
    EnumRegKey $R1 HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall" $R0
    ${If} $R1 == ""
      ${ExitDo}
    ${EndIf}
    ReadRegStr $R2 HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\$R1" "DisplayName"
    ${If} $R2 == "Apex Client"
      ReadRegStr $R3 HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\$R1" "InstallLocation"
      ${If} $R3 != ""
      ${AndIf} $R3 != $INSTDIR
        Call ApexRemoveOld
      ${EndIf}
    ${EndIf}
    IntOp $R0 $R0 + 1
  ${Loop}

  SetRegView 64
  StrCpy $R0 0
  ${Do}
    EnumRegKey $R1 HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall" $R0
    ${If} $R1 == ""
      ${ExitDo}
    ${EndIf}
    ReadRegStr $R2 HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\$R1" "DisplayName"
    ${If} $R2 == "Apex Client"
      ReadRegStr $R3 HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\$R1" "InstallLocation"
      ${If} $R3 != ""
      ${AndIf} $R3 != $INSTDIR
        Call ApexRemoveOld
      ${EndIf}
    ${EndIf}
    IntOp $R0 $R0 + 1
  ${Loop}

  SetRegView 32
  StrCpy $R0 0
  ${Do}
    EnumRegKey $R1 HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall" $R0
    ${If} $R1 == ""
      ${ExitDo}
    ${EndIf}
    ReadRegStr $R2 HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\$R1" "DisplayName"
    ${If} $R2 == "Apex Client"
      ReadRegStr $R3 HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\$R1" "InstallLocation"
      ${If} $R3 != ""
      ${AndIf} $R3 != $INSTDIR
        Call ApexRemoveOld
      ${EndIf}
    ${EndIf}
    IntOp $R0 $R0 + 1
  ${Loop}
  SetRegView lastused

  ; ---- 2. shortcuts of the copy that was just removed -------------------
  ${If} $R9 == 1
    Delete "$DESKTOP\Apex Client.lnk"
    Delete "$SMPROGRAMS\Apex Client.lnk"
    RMDir "$SMPROGRAMS\Apex Client"
  ${EndIf}

  ; ---- 3. junk from older builds; logs and game data stay --------------
  RMDir /r "$APPDATA\ApexClient\cache"
  RMDir /r "$APPDATA\ApexClient\tmp"
  RMDir /r "$APPDATA\ApexClient\Crashpad"
  Delete "$APPDATA\ApexClient\*.part"
  RMDir /r "$LOCALAPPDATA\apex-client"

  ; the old Java launcher's folder, only when it holds no game data
  ${If} ${FileExists} "$APPDATA\ApexLauncher\*.*"
  ${AndIfNot} ${FileExists} "$APPDATA\ApexLauncher\game\*.*"
  ${AndIfNot} ${FileExists} "$APPDATA\ApexLauncher\mods\*.*"
  ${AndIfNot} ${FileExists} "$APPDATA\ApexLauncher\instances\*.*"
    RMDir /r "$APPDATA\ApexLauncher"
  ${EndIf}
FunctionEnd

Function ApexRemoveOld
  ${If} ${FileExists} "$R3\Uninstall.exe"
    ExecWait '"$R3\Uninstall.exe" /S _?=$R3'
  ${EndIf}
  RMDir /r "$R3"
  StrCpy $R9 1
FunctionEnd
!endif
