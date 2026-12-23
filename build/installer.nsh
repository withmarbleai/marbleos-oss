!include "LogicLib.nsh"

!macro customInstall
  ${ifNot} ${isUpdated}
    SetOutPath "$PLUGINSDIR"
    File /oname=$PLUGINSDIR\vc_redist.x64.exe "${BUILD_RESOURCES_DIR}\windows\vc_redist.x64.exe"
    ExecWait '"$PLUGINSDIR\vc_redist.x64.exe" /install /quiet /norestart' $0
    ${if} $0 == 0
    ${orIf} $0 == 1638
    ${orIf} $0 == 3010
    ${else}
      MessageBox MB_OK|MB_ICONEXCLAMATION "MarbleOS installed, but the bundled Microsoft Visual C++ runtime installer exited with code $0. MarbleOS will retry this dependency before installing Codex."
    ${endIf}
  ${endIf}
!macroend
