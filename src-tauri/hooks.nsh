!macro NSIS_HOOK_POSTINSTALL
  WriteRegStr SHCTX "Software\Classes\jsched" "" "URL:JSCHED"
  WriteRegStr SHCTX "Software\Classes\jsched" "URL Protocol" ""
  WriteRegStr SHCTX "Software\Classes\jsched\shell\open\command" "" '"$INSTDIR\${MAINBINARYNAME}.exe" "%1"'
!macroend
!macro NSIS_HOOK_POSTUNINSTALL
  DeleteRegKey SHCTX "Software\Classes\jsched"
!macroend
