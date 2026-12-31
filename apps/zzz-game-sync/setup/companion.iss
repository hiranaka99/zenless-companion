; Per-player only. The signed launcher retains all machine-level operations.
#define AppExe "Zenless Companion.exe"
#ifdef CompileCheck
  #define AppDir TestRoot + "\app"
  #define AppLink TestRoot + "\links\Zenless Companion"
#else
  #define AppDir "{localappdata}\Programs\Zenless Companion"
  #define AppLink "{userprograms}\Zenless Companion"
#endif
#if Ver < EncodeVer(6, 5, 0)
  #error Inno Setup 6.5 or later is required
#endif
[Setup]
#ifdef CompileCheck
AppId=ZenlessCompanionWizardTest
CreateUninstallRegKey=no
#else
AppId=io.github.hiranaka99.zenless-companion
#endif
AppName=Zenless Companion
AppVersion={#DesktopVersion}
AppPublisher=Zenless Companion
DefaultDirName={#AppDir}
UsePreviousAppDir=no
DisableDirPage=yes
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
ArchitecturesAllowed=x64os
ArchitecturesInstallIn64BitMode=x64os
MinVersion=10.0.22000
UninstallDisplayIcon={app}\{#AppExe}
OutputBaseFilename=companion-wizard
SetupIconFile=..\..\zzz-frontend\public\favicon.ico
WizardStyle=modern
Compression=lzma2/fast
CloseApplications=no
RestartApplications=no
SetupLogging=no
#ifndef CompileCheck
SignTool=pilot
SignedUninstaller=yes
#endif

[Files]
Source: "{#Desktop}"; DestDir: "{app}"; DestName: "{#AppExe}"; Flags: ignoreversion

[Icons]
Name: "{#AppLink}"; Filename: "{app}\{#AppExe}"; WorkingDir: "{app}"; Flags: uninsneveruninstall; Check: ShortcutAvailable

#ifndef CompileCheck
[Run]
Filename: "{app}\{#AppExe}"; WorkingDir: "{app}"; Description: "Open Zenless Companion"; Flags: nowait postinstall skipifsilent
#endif

[Code]
var
  Actions: TInputOptionWizardPage;
  Removing: Boolean;

function ShortcutAvailable: Boolean;
var
  Link: String;
  Shell: Variant;
begin
  Link := ExpandConstant('{#AppLink}.lnk');
  Result := not FileExists(Link);
  if not Result then
  begin
    try
      Shell := CreateOleObject('WScript.Shell');
      Result := CompareText(Shell.CreateShortcut(Link).TargetPath,
        ExpandConstant('{app}\{#AppExe}')) = 0;
    except
      Result := False;
    end;
  end;
end;

function LauncherMatches: Boolean;
var
  Path: String;
begin
  Path := GetEnv('ZC_LAUNCHER');
  Result := FileExists(Path) and
    (CompareText(GetSHA256OfFile(Path), GetEnv('ZC_LAUNCHER_SHA256')) = 0);
end;

function InitializeSetup: Boolean;
begin
#ifdef CompileCheck
  Result := WizardSilent and FileExists(ExpandConstant('{#TestRoot}\fixture.txt'));
#else
  Result := not IsAdmin and not WizardSilent and LauncherMatches;
  if not Result then
    MsgBox('Open companion-installer.exe normally from your Windows account.', mbError, MB_OK);
#endif
end;

procedure InitializeWizard;
begin
  Actions := CreateInputOptionPage(wpWelcome, 'Zenless Companion',
    'Choose what to install or manage.',
#ifdef RealCapture
    'Game sync requires administrator approval. In this private test build, it reads ZZZ network traffic while turned on.',
#else
    'Game sync requires administrator approval. This private pilot uses test inventory only.',
#endif
    True, False);
  if FileExists(ExpandConstant('{#AppDir}\{#AppExe}')) then
  begin
    Actions.Add('Update or repair Companion');
    Actions.Add('Update or repair Companion and Game sync');
  end else
  begin
    Actions.Add('Install Companion only');
    Actions.Add('Install Companion with Game sync');
  end;
  Actions.Add('Remove Game sync for this PC');
  Actions.SelectedValueIndex := 0;
end;

// Always call the original signed launcher unelevated. It accepts fixed verbs,
// resolves the console user and stages the verified service setup in Program Files.
function Request(const Action: String): Integer;
var
  Code: Integer;
begin
#ifdef CompileCheck
  if Action = '--prepare-app' then Result := 0 else Result := 1;
#else
  Result := 1;
  if LauncherMatches and Exec(GetEnv('ZC_LAUNCHER'), Action,
    ExpandConstant('{sys}'), SW_SHOWNORMAL, ewWaitUntilTerminated, Code) then
    Result := Code;
#endif
end;

procedure CancelButtonClick(CurPageID: Integer; var Cancel, Confirm: Boolean);
begin
  if Removing then
    Confirm := False;
end;

function NextButtonClick(CurPageID: Integer): Boolean;
begin
  Result := True;
  if (CurPageID = Actions.ID) and (Actions.SelectedValueIndex = 2) then
  begin
    Result := False;
    if Request('--request-remove') = 0 then
    begin
      Removing := True;
      WizardForm.Close;
    end;
  end;
end;

function UpdateReadyMemo(Space, NewLine, UserInfoInfo, DirInfo, TypeInfo,
  ComponentsInfo, GroupInfo, TasksInfo: String): String;
begin
  Result := Actions.CheckListBox.Items[Actions.SelectedValueIndex] + NewLine + NewLine + DirInfo;
end;

function PrepareToInstall(var NeedsRestart: Boolean): String;
begin
  Result := 'Setup could not continue. Close Companion and retry from the original installer.';
  if CompareText(ExpandConstant('{app}'), ExpandConstant('{#AppDir}')) <> 0 then Exit;
  case Actions.SelectedValueIndex of
    0: if Request('--prepare-app') = 0 then Result := '';
    1: case Request('--prepare-with-sync') of
         0: Result := '';
         2: Result := 'Game sync setup was declined or blocked. Your previous app was kept. Choose Back to retry or update Companion alone.';
       end;
  end;
end;

function InitializeUninstall: Boolean;
var
  App: String;
begin
  App := ExpandConstant('{app}\{#AppExe}');
  Result := not FileExists(App) or (CompareText(GetSHA256OfFile(App), '{#DesktopHash}') = 0);
  if not Result then
    MsgBox('The installed app has changed. Repair Companion before uninstalling.', mbError, MB_OK);
end;

procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
begin
  if (CurUninstallStep = usUninstall) and ShortcutAvailable then
    DeleteFile(ExpandConstant('{#AppLink}.lnk'));
end;

[Messages]
ConfirmUninstall=Remove Zenless Companion for your account?%n%nYour data and Game sync will stay. To remove Game sync separately, reopen the installer and choose Remove Game sync for this PC.
