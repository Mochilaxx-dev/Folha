// Meu DP — app do funcionário (Android). Abre por dentro o site do funcionário,
// então tudo o que a empresa faz no portal aparece aqui na hora.
// Também pega o token de notificação do celular e entrega ao site (o site grava no banco).
import { StatusBar } from 'expo-status-bar';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import type { ShouldStartLoadRequest } from 'react-native-webview/lib/WebViewTypes';

const SITE = 'https://mochilaxx-dev.github.io/Folha/funcionario/';
const DENTRO_DO_APP = 'https://mochilaxx-dev.github.io/Folha/';
const COR = '#3b2c99';

// Mostra a notificação mesmo com o app aberto
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

// Pede permissão e devolve o token do celular (ou null se não for possível)
async function pegarTokenPush(): Promise<string | null> {
  try {
    if (!Device.isDevice) return null;
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
    if (status !== 'granted') return null;
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('lembretes', {
        name: 'Lembretes',
        importance: Notifications.AndroidImportance.HIGH,
      });
    }
    const projectId = Constants.expoConfig?.extra?.eas?.projectId;
    const t = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
    return t.data;
  } catch {
    return null;
  }
}

function Folha() {
  const web = useRef<any>(null);
  const [podeVoltar, setPodeVoltar] = useState(false);
  const [semInternet, setSemInternet] = useState(false);
  const [paginaPronta, setPaginaPronta] = useState(false);
  const [token, setToken] = useState<string | null>(null);

  useEffect(() => {
    pegarTokenPush().then(setToken);
  }, []);

  // Quando a página e o token estiverem prontos, entrega o token ao site
  useEffect(() => {
    if (!paginaPronta || !token) return;
    web.current?.injectJavaScript(
      `window.__pushToken = ${JSON.stringify(token)}; window.dispatchEvent(new Event('push-token')); true;`
    );
  }, [paginaPronta, token]);

  // Botão "voltar" do Android volta dentro do app antes de fechá-lo
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (podeVoltar) {
        web.current?.goBack();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [podeVoltar]);

  // Endereços de fora do site (ex.: WhatsApp do RH) abrem fora do app
  const abrirFora = useCallback((url: string) => {
    Linking.openURL(url).catch(() => {});
  }, []);

  const permitir = useCallback((req: ShouldStartLoadRequest) => {
    if (req.url.startsWith(DENTRO_DO_APP) || req.url.startsWith('about:') || req.url.startsWith('blob:') || req.url.startsWith('data:')) return true;
    if (req.isTopFrame === false) return true;
    abrirFora(req.url);
    return false;
  }, [abrirFora]);

  if (semInternet) {
    return (
      <View style={estilos.centro}>
        <Text style={estilos.titulo}>Sem conexão</Text>
        <Text style={estilos.texto}>Confira a internet do celular e tente de novo.</Text>
        <Pressable style={estilos.botao} onPress={() => setSemInternet(false)}>
          <Text style={estilos.botaoTexto}>Tentar de novo</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <WebView
      ref={web}
      source={{ uri: SITE }}
      style={estilos.web}
      domStorageEnabled
      javaScriptEnabled
      applicationNameForUserAgent="MeuDP/1.0"
      startInLoadingState
      renderLoading={() => (
        <View style={estilos.centro}><ActivityIndicator size="large" color={COR} /></View>
      )}
      onLoadEnd={() => setPaginaPronta(true)}
      onNavigationStateChange={(n: { canGoBack: boolean }) => setPodeVoltar(n.canGoBack)}
      onShouldStartLoadWithRequest={permitir}
      onOpenWindow={(e: { nativeEvent: { targetUrl: string } }) => abrirFora(e.nativeEvent.targetUrl)}
      onError={() => setSemInternet(true)}
      overScrollMode="never"
      setBuiltInZoomControls={false}
    />
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <SafeAreaView style={estilos.tela} edges={['top', 'bottom']}>
        <StatusBar style="dark" />
        <Folha />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: '#ffffff' },
  web: { flex: 1, backgroundColor: '#ffffff' },
  centro: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: '#ffffff' },
  titulo: { fontSize: 20, fontWeight: '700', color: '#222', marginBottom: 8 },
  texto: { fontSize: 15, color: '#555', textAlign: 'center', marginBottom: 20 },
  botao: { backgroundColor: COR, paddingVertical: 12, paddingHorizontal: 24, borderRadius: 8 },
  botaoTexto: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
