import AppKit
import WebKit
import UniformTypeIdentifiers

let pm = "/usr/bin/pmset"
let keys = ["womp","powernap","tcpkeepalive"]
let labels = ["womp":"网络访问唤醒","powernap":"Power Nap","tcpkeepalive":"睡眠时 TCP 保活"]
let savedKey = "AppliedSettingsV1"
let filter = "Entering Sleep|Wake from|FullWake|Display is turned|Sleep Failure|Start powerd|PreventUserIdleSystemSleep|PreventSystemSleep|NoIdleSleepAssertion|Sleep prevented|ShutdownCause"
func run(_ path:String, _ args:[String], grep:String?=nil, limit:Double=50) -> String? {
    let p=Process(), out=Pipe(), mid=Pipe(), g=Process()
    p.executableURL=URL(fileURLWithPath:path); p.arguments=args
    p.standardError=FileHandle.nullDevice
    p.standardOutput=grep == nil ? out : mid
    do {
        if let pattern=grep {
            g.executableURL=URL(fileURLWithPath:"/usr/bin/grep")
            g.arguments=["-E",pattern]; g.standardInput=mid; g.standardOutput=out
            g.environment=["LC_ALL":"C"]; g.standardError=FileHandle.nullDevice
            try g.run()
        }
        try p.run()
        let timeout=DispatchWorkItem { if p.isRunning { p.terminate() } }
        DispatchQueue.global().asyncAfter(deadline:.now()+limit,execute:timeout)
        let d=out.fileHandleForReading.readDataToEndOfFile()
        p.waitUntilExit(); timeout.cancel()
        if grep != nil {g.waitUntilExit();if g.terminationStatus>1{return nil}}
        return p.terminationStatus == 0 ? String(decoding:d,as:UTF8.self) : nil
    } catch {if g.isRunning { g.terminate() };return nil}
}
func config() -> [String:Int] {
    guard let s=run(pm,["-g","custom"]) else{return [:]}
    var result=[String:Int](), prefix=""
    for line in s.components(separatedBy:"\n"){
        if line.hasSuffix(":"){prefix=line.contains("AC Power") ? "c" : line.contains("Battery Power") ? "b" : "";continue}
        let f=line.split(whereSeparator:{$0.isWhitespace})
        if !prefix.isEmpty,f.count==2,keys.contains(String(f[0])),let v=Int(f[1]),[0,1].contains(v){result[prefix+"."+f[0]]=v}
    }
    return result
}
func profile(_ s:String)->String{s.hasPrefix("c.") ? "接电" : "电池"}
func changes(_ fields:[String],_ value:Int)->String {
    ["c","b"].compactMap { p -> String? in
        let options=keys.filter{fields.contains(p+"."+$0)}.map{"\($0) \(value)"}
        return options.isEmpty ? nil : pm+" -"+p+" "+options.joined(separator:" ")
    }.joined(separator:" && ")
}
var saved:[String] { (UserDefaults.standard.stringArray(forKey:savedKey) ?? []).filter{!changes([$0],1).isEmpty} }
func save(_ fields:[String]){UserDefaults.standard.set(fields,forKey:savedKey);UserDefaults.standard.synchronize()}
func settings()->[String:Any]{["values":config(),"saved":saved]}
func driver(_ start:Int,_ end:Int)->String?{
    let f=DateFormatter(); f.locale=Locale(identifier:"en_US_POSIX");f.dateFormat="yyyy-MM-dd HH:mm:ss"
    func str(_ s:Int)->String{f.string(from:Date(timeIntervalSince1970:Double(s)))}
    let pred = #"(process == "bluetoothd" AND eventMessage CONTAINS "reasonWasBluetooth") OR (process == "kernel" AND eventMessage CONTAINS "Wake reason<")"#
    guard let log=run("/usr/bin/log",["show","--info","--style","compact","--start",str(start-2),"--end",str(end+3),"--predicate",pred],limit:120) else{return nil}
    return log.components(separatedBy:"\n").compactMap{ l -> String? in
        guard let m=l.range(of:"reasonWasBluetooth:[01]|Wake reason<[^>]+>",options:.regularExpression) else{return nil}
        return String(l.prefix(23))+" "+l[m]
    }.joined(separator:"\n")
}
final class App:NSObject,NSApplicationDelegate,WKScriptMessageHandler,WKNavigationDelegate,NSWindowDelegate {
    var win:NSWindow!
    var web:WKWebView!
    var busy=false,reading=false,serial=0
    var radioCache=[Int:String]()
    var inFlight=Set<Int>()
    var timer:Timer?
    var lastRefresh=Date.distantPast
    func applicationDidFinishLaunching(_ notification:Notification){
        let menu=NSMenu(), app=NSMenu(),edit=NSMenu()
        menu.addItem(withTitle:"安睡",action:nil,keyEquivalent:"").submenu=app
        app.addItem(withTitle:"关于安睡",action:#selector(NSApplication.orderFrontStandardAboutPanel(_:)),keyEquivalent:"")
        app.addItem(withTitle:"刷新记录",action:#selector(refresh),keyEquivalent:"r")
        app.addItem(.separator())
        app.addItem(withTitle:"隐藏安睡",action:#selector(NSApplication.hide(_:)),keyEquivalent:"h")
        app.addItem(withTitle:"关闭窗口",action:#selector(NSWindow.performClose(_:)),keyEquivalent:"w")
        app.addItem(withTitle:"退出安睡",action:#selector(NSApplication.terminate(_:)),keyEquivalent:"q")
        menu.addItem(withTitle:"编辑",action:nil,keyEquivalent:"").submenu=edit
        edit.addItem(withTitle:"拷贝",action:#selector(NSText.copy(_:)),keyEquivalent:"c")
        edit.addItem(withTitle:"全选",action:#selector(NSText.selectAll(_:)),keyEquivalent:"a")
        NSApp.mainMenu=menu
        let c=WKWebViewConfiguration(); c.websiteDataStore = .nonPersistent()
        c.userContentController.add(self,name:"native")
        web=WKWebView(frame:.zero,configuration:c);web.navigationDelegate=self
        let frame=NSScreen.main?.visibleFrame ?? NSRect(x:0,y:0,width:1350,height:900)
        win=NSWindow(contentRect:NSRect(x:0,y:0,width:min(1210,frame.width-40),height:min(840,frame.height-64)),styleMask:[.titled,.resizable,.closable,.miniaturizable],backing:.buffered,defer:false)
        win.title="安睡";win.contentMinSize=NSSize(width:900,height:610);win.contentView=web
        win.center();win.setFrameAutosaveName("AnshuiWindow");win.delegate=self;win.isReleasedWhenClosed=false
        #if QA
        win.setFrameOrigin(NSPoint(x:-9000,y:-9000))
        win.orderBack(nil)
        DispatchQueue.main.asyncAfter(deadline:.now()+6){self.check()}
        #else
        win.makeKeyAndOrderFront(nil);NSApp.activate(ignoringOtherApps:true)
        #endif
        web.loadHTMLString(page,baseURL:nil)
        let nc=NSWorkspace.shared.notificationCenter
        for name in [NSWorkspace.didWakeNotification,NSWorkspace.screensDidWakeNotification]{
            nc.addObserver(self,selector:#selector(wake),name:name,object:nil)
        }
        timer=Timer.scheduledTimer(withTimeInterval:180,repeats:true){[weak self] _ in
            guard let self, self.win.occlusionState.contains(.visible),NSApp.isActive else{return}
            self.refresh()
        };timer?.tolerance=20
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender:NSApplication)->Bool{true}
    func applicationDidBecomeActive(_ n:Notification){if lastRefresh != .distantPast && Date().timeIntervalSince(lastRefresh)>60{refresh()}}
    @objc func wake(){DispatchQueue.main.asyncAfter(deadline:.now()+5){if Date().timeIntervalSince(self.lastRefresh)>4 { self.refresh() }}}
    func webView(_ webView:WKWebView,decidePolicyFor action:WKNavigationAction,decisionHandler:@escaping (WKNavigationActionPolicy)->Void){
        decisionHandler(action.request.url?.absoluteString=="about:blank" ? .allow : .cancel)
    }
    func webViewWebContentProcessDidTerminate(_ webView:WKWebView){webView.loadHTMLString(page,baseURL:nil)}
    func send(_ event:String,_ data:Any){
        guard let bytes=try? JSONSerialization.data(withJSONObject:[event,data]) else{return}
        web.evaluateJavaScript("receive(..."+String(decoding:bytes,as:UTF8.self)+")"){_,error in if let error{NSLog("%@",error.localizedDescription)}}
    }
    @objc func refresh(){
        if reading || busy{return};reading=true;lastRefresh=Date()
        send("loading",true)
        DispatchQueue.global(qos:.utility).async{
            let log=run(pm,["-g","log"],grep:filter)
            let data:[String:Any]=["log":log ?? "","failed":log==nil,"settings":settings(),"live":run(pm,["-g","assertions"]) ?? "","sched":run(pm,["-g","sched"]) ?? "","battery":run(pm,["-g","batt"]) ?? ""]
            DispatchQueue.main.async{ self.reading=false;self.send("report",data) }
        }
    }
    func inspect(_ start:Int,_ end:Int){
        guard start>0,end>start,end-start<=172800,end<=Int(Date().timeIntervalSince1970)+10 else{send("radio",["start":start,"error":true]);return}
        if inFlight.contains(start){return}
        if let log=radioCache[start]{send("radio",["start":start,"log":log]);return}
        serial+=1;let id=serial
        DispatchQueue.main.asyncAfter(deadline:.now()+0.45){
            if self.serial != id{return}
            self.inFlight.insert(start)
            DispatchQueue.global(qos:.background).async{
                let log=driver(start,end)
                DispatchQueue.main.async{ self.inFlight.remove(start); self.radioCache[start]=log; self.send("radio",["start":start,"log":log ?? "","error":log==nil]) }
            }
        }
    }
    func alert(_ title:String,_ info:String,_ button:String)->Bool{
        let a=NSAlert();a.messageText=title;a.informativeText=info
        a.addButton(withTitle:button);a.addButton(withTitle:"取消");return a.runModal() == .alertFirstButtonReturn
    }
    func apply(_ restore:Bool,_ selection:[String],_ sleep:Bool){
        guard !busy else{return};busy=true;defer{busy=false}
        let old=config(), prior=saved
        let requested=restore ? prior:selection
        let fields=old.keys.filter{requested.contains($0)&&old[$0]==(restore ? 0:1)}.sorted()
        if requested.contains(where:{old[$0]==nil || (!restore && old[$0] != 1)}) {
            send("done",["message":"电源配置已变化或不可读，请刷新后重试。","settings":settings()]);return
        }
        let detail=fields.map{profile($0)+" · "+(labels[String($0.dropFirst(2))] ?? "")}.joined(separator:"\n")
        let warning=fields.contains(where:{$0.hasSuffix(".tcpkeepalive")}) && !restore ? "\n关闭 TCP 保活可能影响「查找」和睡眠时的联网功能。":""
        let info=(fields.isEmpty ? "不更改电源设置。" : (restore ? "重新开启以下项目\n" : "持续关闭以下项目，直至手动恢复\n")+detail+warning)+(sleep ? "\n将立即请求系统睡眠，请先保存工作。":"")
        guard alert(restore ? "恢复原有电源设置？" : "确认一键安睡方案？",info,restore ? "恢复" : sleep ? "确认并睡眠":"应用设置") else{return}
        #if !QA
        if !fields.isEmpty {
            if !restore{save(Array(Set(prior+fields)))}
            let cmd=changes(fields,restore ? 1:0)
            let result=run("/usr/bin/osascript",["-e","do shell script \"\(cmd)\" with administrator privileges"],limit:150)
            let now=config()
            save(saved.filter{now[$0] != 1})
            if result==nil || fields.contains(where:{now[$0] != (restore ? 1:0)}){
                send("done",["settings":settings(),"message":"未能全部确认更改，可能已取消授权。请检查当前设置，已关闭的项目可手动恢复。"]);return
            }
        } else if restore {save([])}
        var message=restore ? "电源配置已恢复。" : "已应用所选设置。"
        if sleep {message=run(pm,["sleepnow"]) != nil ? "已发送睡眠请求。亮屏后请核对新记录。" : "睡眠请求失败。已应用的设置可在一键安睡中恢复。"}
        send("done",["settings":settings(),"message":message])
        #endif
    }
    func userContentController(_ controller:WKUserContentController,didReceive message:WKScriptMessage){
        guard message.frameInfo.isMainFrame,let m=message.body as? [String:Any],let op=m["op"] as? String else{return}
        switch op {
        case "load":refresh()
        case "radio":if let s=m["start"] as? Int,let e=m["end"] as? Int {if m["force"] as? Bool == true{radioCache[s]=nil};inspect(s,e)}
        case "refreshSettings":send("settings",settings())
        case "apply","restore":apply(op=="restore",m["fields"] as? [String] ?? [],op=="apply" && m["sleep"] as? Bool==true)
        case "bluetooth","network":
            let pane=op=="bluetooth" ? "com.apple.BluetoothSettings":"com.apple.Network-Settings.extension"
            if let u=URL(string:"x-apple.systempreferences:"+pane){NSWorkspace.shared.open(u)}
        case "export":
            guard let html=m["html"] as? String else{return}
            let panel=NSSavePanel();panel.allowedContentTypes=[.html];panel.nameFieldStringValue="安睡报告.html"
            panel.beginSheetModal(for:win){res in
                if res == .OK,let url=panel.url{
                    do{try html.write(to:url,atomically:true,encoding:.utf8); self.send("toast","已保存离线报告。")}
                    catch{self.send("toast","保存失败，请换一个位置。")}
                }
            }
        default:break
        }
    }
}
let delegate=App()
let app=NSApplication.shared
#if QA
app.setActivationPolicy(.accessory)
#else
app.setActivationPolicy(.regular)
#endif
app.delegate=delegate
app.run()

#if QA
extension App {
    func snapshot(_ name:String,_ then:@escaping ()->Void){
        let options=WKSnapshotConfiguration()
        options.snapshotWidth=NSNumber(value:win.contentView!.bounds.width)
        web.takeSnapshot(with:options){im,err in
            if let t=im?.tiffRepresentation,let d=NSBitmapImageRep(data:t)?.representation(using:.png,properties:[:]){
                try? d.write(to:URL(fileURLWithPath:FileManager.default.currentDirectoryPath+"/build/"+name+".png"))
            }
            then()
        }
    }
    func check(){
        web.evaluateJavaScript("!!(selected && idxs[selected.start])"){ r,e in
            if e != nil {print(e!);NSApp.terminate(nil);return}
            if !(r as? Bool ?? false), Date().timeIntervalSince(self.lastRefresh)<52 {
                DispatchQueue.main.asyncAfter(deadline:.now()+2){self.check()};return
            }
            self.web.evaluateJavaScript("JSON.stringify([sessions.length,groups(selected,idxs[selected.start]).map(g=>[g.id,g.items.length]),data.settings,document.body.scrollWidth])"){r,_ in print(r ?? "?");fflush(stdout)}
            self.snapshot("latest"){
                var script="exportHTML()"
                if let path=ProcessInfo.processInfo.environment["ANSHUI_QA_NIGHT"],let sample=try? String(contentsOfFile:path,encoding:.utf8) {
                    let text=String(decoding:try! JSONSerialization.data(withJSONObject:[sample]),as:UTF8.self)
                    script="selected=sessions.find(s=>day(s.start)!==day(s.end));idxs[selected.start]=radioIndex(\(text)[0]);render();exportHTML()"
                }
                self.web.evaluateJavaScript(script){result,err in
                    if let html=result as? String{try? html.write(toFile:script=="exportHTML()" ? "build/latest.html" : "build/overnight.html",atomically:true,encoding:.utf8)}
                    self.web.evaluateJavaScript("show('trend');show('live');show('report');plan();document.querySelector('dialog').close();fold(document.querySelector('#analysis button:last-child'));document.querySelectorAll('details[open]').length"){res,er in
                        print("expanded",res ?? "failed",er ?? "");fflush(stdout)
                        NSApp.terminate(nil)
                    }
                }
            }
        }
    }
}
#endif
