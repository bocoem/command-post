import Foundation
import AuthenticationServices
import CryptoKit
import UIKit

/// County ArcGIS sign-in for reviewers, in the system sign-in sheet (OAuth 2.0 with PKCE, no secret in the app).
/// Same app item and same sign-in as the website's Preplan Builder; only the return address is the app's own.
@MainActor
final class ArcSignIn: NSObject, ASWebAuthenticationPresentationContextProviding {
    struct Auth { let token: String; let expiresMs: Double; let refresh: String?; let user: String? }
    enum Failure: Error { case cancelled, failed(String) }

    private var session: ASWebAuthenticationSession?

    func start(_ done: @escaping (Result<Auth, Failure>) -> Void) {
        guard session == nil else { return }
        let verifier = Self.random(32)
        let challenge = Self.b64url(Data(SHA256.hash(data: Data(verifier.utf8))))
        let state = Self.random(12)
        var c = URLComponents(url: AppConfig.portal.appendingPathComponent("sharing/rest/oauth2/authorize"), resolvingAgainstBaseURL: false)!
        c.queryItems = [
            .init(name: "client_id", value: AppConfig.clientId),
            .init(name: "response_type", value: "code"),
            .init(name: "redirect_uri", value: AppConfig.redirectURI),
            .init(name: "code_challenge", value: challenge),
            .init(name: "code_challenge_method", value: "S256"),
            .init(name: "state", value: state),
            .init(name: "expiration", value: "20160"),
        ]
        let s = ASWebAuthenticationSession(url: c.url!, callbackURLScheme: AppConfig.callbackScheme) { [weak self] url, error in
            Task { @MainActor in
                self?.session = nil
                if let e = error as? ASWebAuthenticationSessionError, e.code == .canceledLogin { done(.failure(.cancelled)); return }
                if let e = error { done(.failure(.failed(e.localizedDescription))); return }
                guard let url, let q = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems else { done(.failure(.failed("no answer from ArcGIS"))); return }
                func v(_ k: String) -> String? { q.first { $0.name == k }?.value }
                if let err = v("error") { done(.failure(err == "access_denied" ? .cancelled : .failed(v("error_description") ?? err))); return }
                guard v("state") == state, let code = v("code") else { done(.failure(.failed("sign-in check failed, try again"))); return }
                done(await Self.exchange(code: code, verifier: verifier))
            }
        }
        s.presentationContextProvider = self
        s.prefersEphemeralWebBrowserSession = false   // a county sign-in already in Safari is reused
        session = s
        if !s.start() { session = nil; done(.failure(.failed("the sign-in sheet could not open"))) }
    }

    private static func exchange(code: String, verifier: String) async -> Result<Auth, Failure> {
        var req = URLRequest(url: AppConfig.portal.appendingPathComponent("sharing/rest/oauth2/token"))
        req.httpMethod = "POST"
        req.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
        var body = URLComponents()
        body.queryItems = [
            .init(name: "client_id", value: AppConfig.clientId),
            .init(name: "grant_type", value: "authorization_code"),
            .init(name: "code", value: code),
            .init(name: "redirect_uri", value: AppConfig.redirectURI),
            .init(name: "code_verifier", value: verifier),
            .init(name: "f", value: "json"),
        ]
        req.httpBody = (body.percentEncodedQuery ?? "").replacingOccurrences(of: "+", with: "%2B").data(using: .utf8)
        do {
            let (data, _) = try await URLSession.shared.data(for: req)
            guard let j = try JSONSerialization.jsonObject(with: data) as? [String: Any] else { return .failure(.failed("unreadable answer")) }
            guard let token = j["access_token"] as? String else {
                let msg = ((j["error"] as? [String: Any])?["message"] as? String) ?? (j["error_description"] as? String) ?? "no token"
                return .failure(.failed(msg))
            }
            let secs = (j["expires_in"] as? Double) ?? 1800
            return .success(Auth(token: token, expiresMs: (Date().timeIntervalSince1970 + secs - 60) * 1000,
                                 refresh: j["refresh_token"] as? String, user: j["username"] as? String))
        } catch {
            return .failure(.failed("no connection"))
        }
    }

    func presentationAnchor(for s: ASWebAuthenticationSession) -> ASPresentationAnchor {
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        return scenes.flatMap { $0.windows }.first { $0.isKeyWindow } ?? ASPresentationAnchor()
    }

    private static func random(_ n: Int) -> String {
        var g = SystemRandomNumberGenerator()
        return b64url(Data((0..<n).map { _ in UInt8.random(in: .min ... .max, using: &g) }))
    }
    private static func b64url(_ d: Data) -> String {
        d.base64EncodedString().replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "")
    }
}
