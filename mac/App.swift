import AppKit
import WebKit
import UserNotifications
import UniformTypeIdentifiers

private enum Problem: Error { case invalid, stale }
private let sizeLimit = 2 * 1024 * 1024

private func readText(_ file: URL) throws -> String {
    guard file.isFileURL, try file.resourceValues(forKeys: [.isRegularFileKey]).isRegularFile == true else { throw Problem.invalid }
    let handle = try FileHandle(forReadingFrom: file)
    defer { try? handle.close() }
    guard let bytes = try handle.read(upToCount: sizeLimit + 1), bytes.count <= sizeLimit,
          let text = String(data: bytes, encoding: .utf8) else { throw Problem.invalid }
    return text
}

private func revision(_ text: String) throws -> Int {
    let bytes = Data(text.utf8)
    guard bytes.count <= sizeLimit,
          let object = try JSONSerialization.jsonObject(with: bytes) as? [String: Any],
          object["format"] as? Int == 1,
          let n = object["rev"] as? Int, n >= 0, n <= 2147483646,
          let rows = object["items"] as? [[String: Any]], rows.count <= 500,
          let events = object["history"] as? [[String: Any]], events.count <= 250
    else { throw Problem.invalid }
    return n
}

@MainActor
class AccessWindow: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKScriptMessageHandlerWithReply {
    var window: NSWindow!
    var web: WKWebView!
    private let folder = Bundle.main.resourceURL!.appendingPathComponent("ui", isDirectory: true)
    private var index: URL { folder.appendingPathComponent("index.html") }
    lazy var dataRoot: URL = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        .appendingPathComponent("CloudLab Works Access", isDirectory: true)
    private var file: URL { dataRoot.appendingPathComponent("services.json") }
    private var enabled: URL { dataRoot.appendingPathComponent("reminders.enabled") }
    private var scheduling = false

    private func load() throws -> String {
        if !FileManager.default.fileExists(atPath: file.path) {
            return #"{"format":1,"rev":0,"items":[],"history":[]}"#
        }
        return try readText(file)
    }
    private func ensureRoot() throws {
        try FileManager.default.createDirectory(at: dataRoot, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
    }
    private func save(_ next: String) throws {
        guard try revision(next) == revision(load()) + 1 else { throw Problem.stale }
        try ensureRoot()
        try Data(next.utf8).write(to: file, options: .atomic)
    }
    @objc func newService() { web.evaluateJavaScript("window.newService?.()") }
    @objc func settings() { web.evaluateJavaScript("window.showSettings?.()") }
    func setMenu() {
        let menu = NSMenu()
        func group(_ name: String) -> NSMenu {
            let item = NSMenuItem()
            menu.addItem(item)
            let sub = NSMenu(title: name)
            item.submenu = sub
            return sub
        }
        let app = group("CloudLab Works Access")
        app.addItem(withTitle: "About CloudLab Works Access", action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
        app.addItem(withTitle: "Data & Privacy…", action: #selector(settings), keyEquivalent: ",").target = self
        app.addItem(.separator())
        app.addItem(withTitle: "Hide CloudLab Works Access", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        app.addItem(withTitle: "Quit CloudLab Works Access", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        let file = group("File")
        file.addItem(withTitle: "Add Service…", action: #selector(newService), keyEquivalent: "n").target = self
        file.addItem(withTitle: "Close Window", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        let edit = group("Edit")
        for (name, selector, key) in [("Undo","undo:","z"),("Redo","redo:","Z"),("Cut","cut:","x"),("Copy","copy:","c"),("Paste","paste:","v"),("Select All","selectAll:","a")] {
            edit.addItem(withTitle: name, action: NSSelectorFromString(selector), keyEquivalent: key)
        }
        let windows = group("Window")
        windows.addItem(withTitle: "Minimize", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        windows.addItem(withTitle: "Zoom", action: #selector(NSWindow.performZoom(_:)), keyEquivalent: "")
        NSApp.windowsMenu = windows
        NSApp.mainMenu = menu
    }
    func applicationDidFinishLaunching(_ notification: Notification) {
        setMenu()
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        config.preferences.javaScriptCanOpenWindowsAutomatically = false
        config.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "localAccess")
        web = WKWebView(frame: .zero, configuration: config)
        web.navigationDelegate = self
        let screen = NSScreen.main?.visibleFrame.size ?? NSSize(width: 1250, height: 860)
        window = NSWindow(contentRect: NSRect(x:0, y:0, width:min(1330,screen.width-38), height:min(910,screen.height-50)),
            styleMask:[.titled,.closable,.miniaturizable,.resizable], backing:.buffered, defer:false)
        window.title = "CloudLab Works Access"
        window.minSize = NSSize(width: 700, height: 540)
        window.contentView = web
        window.center()
        window.makeKeyAndOrderFront(nil)
        web.loadFileURL(index, allowingReadAccessTo: folder)
        NSApp.activate(ignoringOtherApps:true)
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        let local = action.targetFrame?.isMainFrame == true && action.request.url?.standardizedFileURL == index.standardizedFileURL
        decisionHandler(local ? .allow : .cancel)
    }
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping (Any?, String?) -> Void) {
        guard message.frameInfo.isMainFrame, message.webView === web, web.url?.standardizedFileURL == index.standardizedFileURL,
              let args = message.body as? [String:Any], let op = args["op"] as? String
        else { replyHandler(nil, "Unknown source."); return }
        do {
            switch op {
            case "read": replyHandler(try load(), nil)
            case "save":
                guard let value = args["data"] as? String else { throw Problem.invalid }
                try save(value)
                replyHandler(value,nil)
            case "import":
                let panel = NSOpenPanel()
                panel.title = "Choose an Access backup"
                panel.allowedContentTypes = [.json]
                panel.allowsMultipleSelection = false
                guard panel.runModal() == .OK, let url = panel.url else { replyHandler("",nil); return }
                replyHandler(try readText(url),nil)
            case "export":
                guard let ext = args["ext"] as? String, ["json","ics"].contains(ext),
                      let value = args["data"] as? String, value.utf8.count <= sizeLimit else { throw Problem.invalid }
                let panel = NSSavePanel()
                panel.allowedContentTypes = [UTType(filenameExtension: ext) ?? .data]
                panel.nameFieldStringValue = "CloudLab Access." + ext
                if panel.runModal() == .OK, let url = panel.url { try Data(value.utf8).write(to: url, options:.atomic) }
                replyHandler("",nil)
            case "reminders":
                guard let mode = args["mode"] as? String, ["enable","disable","refresh"].contains(mode),
                      let days = args["dates"] as? [String], days.count <= 2000 else { throw Problem.invalid }
                Task {
                    do { replyHandler(try await self.sync(mode,days),nil) }
                    catch { replyHandler(nil, "Unable to schedule reminders.") }
                }
            default: throw Problem.invalid
            }
        } catch Problem.stale { replyHandler(nil,"The workspace has changed. Reopen it before saving.") }
          catch { replyHandler(nil,"Could not complete this file operation. Check the data and permissions.") }
    }
    private func sync(_ mode: String, _ days: [String]) async throws -> String {
        let fm = FileManager.default
        if mode == "refresh" && !fm.fileExists(atPath: enabled.path) { return "Reminders are off." }
        guard !scheduling else { return "Updating reminders…" }
        scheduling = true
        defer { scheduling = false }
        let center = UNUserNotificationCenter.current()
        if mode == "disable" {
            if fm.fileExists(atPath: enabled.path) { try fm.removeItem(at: enabled) }
            center.removeAllPendingNotificationRequests()
            return "Reminders are off."
        }
        if mode == "enable" {
            guard try await center.requestAuthorization(options:[.alert,.sound]) else { return "Allow notifications in System Settings to continue." }
            try ensureRoot()
            try Data().write(to: enabled, options: .atomic)
        }
        let settings = await center.notificationSettings()
        guard settings.authorizationStatus == .authorized else { return "Notifications are disabled in System Settings." }
        let cal = Calendar(identifier: .gregorian)
        let dates = days.compactMap { day -> DateComponents? in
            let parts = day.split(separator: "-").compactMap { Int($0) }
            guard parts.count == 3 else { return nil }
            var c = DateComponents()
            c.year=parts[0];c.month=parts[1];c.day=parts[2];c.hour=9;c.minute=0
            guard let date = cal.date(from:c), date>Date() else { return nil }
            c.calendar = cal
            return c
        }.prefix(60)
        center.removeAllPendingNotificationRequests()
        for (i,date) in dates.enumerated() {
            let content = UNMutableNotificationContent()
            content.title = "Check your service calendar"
            content.body = "Open CloudLab Works Access to review upcoming or due services."
            content.sound = .default
            let trigger = UNCalendarNotificationTrigger(dateMatching: date, repeats: false)
            try await center.add(UNNotificationRequest(identifier:"access-\(i)",content:content,trigger:trigger))
        }
        return "Reminders enabled. \(dates.count) dates scheduled."
    }
}
