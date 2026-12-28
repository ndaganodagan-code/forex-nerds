import AuthenticationServices
import CryptoKit

/// Google login in the phone's own secure window, because Google refuses to run inside app web pages.
/// Gives back a Google ID token, which app-mode.js hands to the website's Firebase login.
final class GoogleLogin: NSObject, ASWebAuthenticationPresentationContextProviding {
    struct Failure: Error { let message: String }

    // Public values from the Firebase app "ForexNerds iPhone"
    private static let id = "868121661385-ormkgmvn48qd14vjdqu8ttcouo9kqn68"
    private static let client = "\(id).apps.googleusercontent.com"
    private static let scheme = "com.googleusercontent.apps.\(id)"
    private static let back = "\(scheme):/oauth2redirect"

    private var session: ASWebAuthenticationSession?
    private weak var window: UIWindow?

    func start(in window: UIWindow, done: @escaping (Result<String, Failure>) -> Void) {
        self.window = window
        let verifier = Self.random(), state = Self.random()
        var page = URLComponents(string: "https://accounts.google.com/o/oauth2/v2/auth")!
        page.queryItems = [
            "client_id": Self.client, "redirect_uri": Self.back, "response_type": "code", "scope": "openid email profile",
            "prompt": "select_account", "state": state, "code_challenge_method": "S256",
            "code_challenge": Self.base64(Data(SHA256.hash(data: Data(verifier.utf8))))
        ].map { URLQueryItem(name: $0.key, value: $0.value) }

        session = ASWebAuthenticationSession(url: page.url!, callbackURLScheme: Self.scheme) { url, error in
            if let error {
                let closed = (error as? ASWebAuthenticationSessionError)?.code == .canceledLogin
                return done(.failure(Failure(message: closed ? "user-cancelled" : "google-window")))
            }
            let items = url.flatMap { URLComponents(url: $0, resolvingAgainstBaseURL: false)?.queryItems } ?? []
            func value(_ name: String) -> String? { items.first { $0.name == name }?.value }
            guard value("state") == state, let code = value("code") else { return done(.failure(Failure(message: "user-cancelled"))) }
            Self.exchange(code, verifier, done)
        }
        session?.presentationContextProvider = self
        if session?.start() != true { done(.failure(Failure(message: "google-window"))) }
    }

    private static func exchange(_ code: String, _ verifier: String, _ done: @escaping (Result<String, Failure>) -> Void) {
        var request = URLRequest(url: URL(string: "https://oauth2.googleapis.com/token")!)
        request.httpMethod = "POST"
        request.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
        let fields = ["client_id": client, "code": code, "code_verifier": verifier, "grant_type": "authorization_code", "redirect_uri": back]
        let safe = CharacterSet.alphanumerics.union(CharacterSet(charactersIn: "-._~"))
        request.httpBody = Data(fields.map { "\($0.key)=\($0.value.addingPercentEncoding(withAllowedCharacters: safe)!)" }.joined(separator: "&").utf8)
        URLSession.shared.dataTask(with: request) { data, _, _ in
            let json = data.flatMap { try? JSONSerialization.jsonObject(with: $0) as? [String: Any] }
            DispatchQueue.main.async {
                if let token = json?["id_token"] as? String { done(.success(token)) }
                else { done(.failure(Failure(message: data == nil ? "network" : "google-token"))) }
            }
        }.resume()
    }

    private static func random() -> String {
        base64(Data((0..<32).map { _ in UInt8.random(in: .min ... .max) }))     // Swift's generator is cryptographically secure on iOS
    }
    private static func base64(_ data: Data) -> String {
        data.base64EncodedString().replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "")
    }

    func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor { window ?? ASPresentationAnchor() }
}
