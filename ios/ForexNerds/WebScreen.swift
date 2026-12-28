import UIKit
import WebKit

/// Shows forexnerds.online as an app. What the app changes on its pages is in shared/app-mode.js.
final class WebScreen: UIViewController {
    private static let home = URL(string: "https://forexnerds.online/")!
    private var web: WKWebView!
    private let google = GoogleLogin()

    override func viewDidLoad() {
        super.viewDidLoad()
        // The website's page color, seen behind the clock and battery
        view.backgroundColor = UIColor { $0.userInterfaceStyle == .dark ? .black : UIColor(red: 0.957, green: 0.957, blue: 0.949, alpha: 1) }

        let config = WKWebViewConfiguration()
        config.applicationNameForUserAgent = "Version/18.0 Mobile/15E148 Safari/604.1 ForexNerdsApp/ios"
        config.allowsInlineMediaPlayback = true
        config.preferences.isElementFullscreenEnabled = true      // full screen charts
        let file = Bundle.main.url(forResource: "app-mode", withExtension: "js")!
        // Without this file the payments would show, so the app must not start without it
        let script = try! String(contentsOf: file, encoding: .utf8)
        let guarded = "if (/^(www\\.)?forexnerds\\.online$/.test(location.hostname)) {\n\(script)\n}"
        config.userContentController.addUserScript(WKUserScript(source: guarded, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        config.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "FNNative")

        web = WKWebView(frame: .zero, configuration: config)
        web.navigationDelegate = self
        web.uiDelegate = self
        web.allowsBackForwardNavigationGestures = true
        web.isOpaque = false
        web.backgroundColor = .clear
        web.scrollView.backgroundColor = .clear
        web.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(web)
        NSLayoutConstraint.activate([
            web.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor),
            web.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            web.leadingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.leadingAnchor),
            web.trailingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.trailingAnchor)
        ])
        web.load(URLRequest(url: Self.home))
    }

    /// Pages of the website stay in the app. Telegram, WhatsApp, the broker and other sites open outside it.
    private func ours(_ url: URL) -> Bool {
        url.scheme == "https" && ["forexnerds.online", "www.forexnerds.online"].contains(url.host ?? "")
    }

    private func openOutside(_ url: URL) {
        guard ["https", "http", "mailto", "tel", "tg", "whatsapp"].contains(url.scheme ?? "") else { return }
        UIApplication.shared.open(url)
    }
}

extension WebScreen: WKNavigationDelegate {
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url, action.targetFrame?.isMainFrame == true else { return decisionHandler(.allow) }
        if ours(url) || url.scheme == "about" { return decisionHandler(.allow) }
        openOutside(url)
        decisionHandler(.cancel)
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        let e = error as NSError
        if e.code == NSURLErrorCancelled || e.domain == "WebKitErrorDomain" { return }     // another page was opened instead
        let failed = e.userInfo[NSURLErrorFailingURLErrorKey] as? URL
        let alert = UIAlertController(title: "No internet", message: "ForexNerds needs a connection. Check yours, then try again.", preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "Try again", style: .default) { [weak self] _ in
            self?.web.load(URLRequest(url: failed ?? Self.home))
        })
        if presentedViewController == nil { present(alert, animated: true) }
    }

    /// iOS closed the page to free memory
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { webView.reload() }
}

extension WebScreen: WKUIDelegate {
    /// Links that open a new tab
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = action.request.url { if ours(url) { webView.load(action.request) } else { openOutside(url) } }
        return nil
    }

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        ask(message, cancel: false) { _ in completionHandler() }
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        ask(message, cancel: true, then: completionHandler)
    }

    private func ask(_ message: String, cancel: Bool, then done: @escaping (Bool) -> Void) {
        guard presentedViewController == nil else { return done(false) }
        let alert = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        if cancel { alert.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in done(false) }) }
        alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in done(true) })
        present(alert, animated: true)
    }
}

extension WebScreen: WKScriptMessageHandlerWithReply {
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage, replyHandler: @escaping (Any?, String?) -> Void) {
        guard message.frameInfo.isMainFrame, ours(message.frameInfo.request.url ?? URL(fileURLWithPath: "/")),
              message.body as? String == "google", let window = view.window else { return replyHandler(nil, "operation-not-supported") }
        google.start(in: window) { result in
            switch result {
            case .success(let token): replyHandler(token, nil)
            case .failure(let error): replyHandler(nil, error.message)
            }
        }
    }
}
