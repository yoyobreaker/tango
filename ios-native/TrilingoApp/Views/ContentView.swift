import SwiftUI

struct ContentView: View {
    @StateObject private var store = VocabStore()
    @Environment(\.scenePhase) private var scenePhase

    var body: some View {
        ZStack(alignment: .top) {
            TabView(selection: $store.activeTab) {
                StudyView(store: store)
                    .tabItem {
                        Label("背單字", systemImage: "rectangle.stack.fill")
                    }
                    .tag(AppTab.study)

                QuizView(store: store)
                    .tabItem {
                        Label("小考區", systemImage: "checkmark.seal.fill")
                    }
                    .tag(AppTab.quiz)

                LibraryView(store: store)
                    .tabItem {
                        Label("單字庫", systemImage: "book.fill")
                    }
                    .tag(AppTab.library)

                SettingsStatsView(store: store)
                    .tabItem {
                        Label("設定與統計", systemImage: "gearshape.fill")
                    }
                    .tag(AppTab.settings)
            }

            if let toast = store.dropToast {
                Text(toast)
                    .font(.system(size: 13, weight: .semibold))
                    .foregroundColor(.white)
                    .padding(.horizontal, 14)
                    .padding(.vertical, 10)
                    .background(.ultraThinMaterial.opacity(0.95))
                    .background(Color.black.opacity(0.75))
                    .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
                    .shadow(radius: 8)
                    .padding(.horizontal, 16)
                    .padding(.top, 52)
                    .transition(.move(edge: .top).combined(with: .opacity))
                    .onTapGesture {
                        store.dropToast = nil
                    }
            }
        }
        .preferredColorScheme(store.preferredColorScheme)
        .onChange(of: scenePhase) { newPhase in
            if newPhase == .active {
                store.refreshOnForeground()
            }
        }
        .onOpenURL { url in
            store.handleDeepLink(url)
        }
    }
}
