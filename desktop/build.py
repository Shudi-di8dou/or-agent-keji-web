"""Build from web repository root: python desktop/build.py <WebView2 binaries folder> <path to wix.exe>."""
import os, sys, subprocess, uuid, tempfile, shutil
import xml.etree.ElementTree as ET
from pathlib import Path

root = Path(__file__).resolve().parent.parent
deps, wix = (Path(v).resolve() for v in sys.argv[1:3])
csc = Path(os.environ['WINDIR'])/'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
out = root/'downloads/Kj-OR-Setup-x64.msi'
out.parent.mkdir(exist_ok=True)
icon = root/'desktop/Kj-OR.ico'
upgrade = '418fb689-606d-4e04-8617-008f8b081511'
core = 'Microsoft.Web.WebView2.Core.dll'
forms = 'Microsoft.Web.WebView2.WinForms.dll'
sub = ET.SubElement

def build(work):
    base = work/'app'
    web = base/'web'
    web.mkdir(parents=True)
    for name in [core, forms, 'WebView2Loader.dll', 'LICENSE.txt']:
        shutil.copyfile(deps/name, base/name)
    subprocess.run([csc, '/nologo','/codepage:65001','/target:winexe','/platform:x64','/optimize+',
                    '/win32icon:'+str(icon), '/out:'+str(base/'Kj-OR.exe'),
                    '/reference:'+str(base/core), '/reference:'+str(base/forms), root/'desktop/App.cs'], check=True)
    for name in ['index.html','styles.css','brand.png','app.js','client.js','solver.js','model.js','files.js']:
        shutil.copyfile(root/name,web/name)
    shutil.copytree(root/'vendor',web/'vendor')
    wixdoc = ET.Element('Wix',xmlns='http://wixtoolset.org/schemas/v4/wxs')
    pkg = sub(wixdoc,'Package',Name='Kj-OR',Manufacturer="Keji's group",Version='1.0.1',
              UpgradeCode=upgrade,Scope='perUser',Language='1033')
    sub(pkg,'MajorUpgrade',DowngradeErrorMessage='A newer version of Kj-OR is already installed.')
    sub(pkg,'MediaTemplate',EmbedCab='yes')
    sub(pkg,'Icon',Id='KjOR.ico',SourceFile=str(icon))
    sub(pkg,'Property',Id='ARPPRODUCTICON',Value='KjOR.ico')
    for name in ['ProgramMenuFolder','DesktopFolder']:
        sub(pkg,'StandardDirectory',Id=name)
    install = sub(sub(pkg,'StandardDirectory',Id='LocalAppDataFolder'),'Directory',Id='INSTALLDIR',Name='Kj-OR')
    feature = sub(pkg,'Feature',Id='Workspace',Title='Kj-OR',Level='1')
    def files(folder,node):
        guid = uuid.uuid5(uuid.UUID(upgrade), folder.relative_to(base).as_posix())
        cid = 'C'+guid.hex
        children = sorted(folder.iterdir())
        if any(p.is_file() for p in children):
            comp = sub(node,'Component',Id=cid,Guid=str(guid))
            sub(feature,'ComponentRef',Id=cid)
            sub(comp,'RegistryValue',Root='HKCU',Key=r'Software\Kj-OR',Name=cid,Type='integer',Value='1',KeyPath='yes')
            sub(comp,'RemoveFolder',Id='Clean'+cid,On='uninstall')
            for p in children:
                if p.is_file():
                    f = sub(comp,'File',Source=str(p))
                    if p.name=='Kj-OR.exe':
                        f.set('Id','Launcher')
                        for d in ['DesktopFolder','ProgramMenuFolder']:
                            sub(comp,'Shortcut',Id='Launch'+d,Directory=d,Name='Kj-OR',Target='[#Launcher]',WorkingDirectory='INSTALLDIR',Icon='KjOR.ico')
        for p in children:
            if p.is_dir():
                files(p,sub(node,'Directory',Name=p.name))
    files(base,install)
    ET.ElementTree(wixdoc).write(work/'setup.wxs',encoding='utf-8',xml_declaration=True)
    subprocess.run([wix,'build','setup.wxs','-arch','x64','-pdbtype','none','-o',out],cwd=work,check=True)

with tempfile.TemporaryDirectory() as tmp:
    build(Path(tmp))
