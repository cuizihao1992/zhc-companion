import { Ionicons } from "@expo/vector-icons";
import * as Notifications from "expo-notifications";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useColorScheme,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

type Project = {
  id: string;
  name: string;
  path: string;
  tags: string[];
  scripts: Record<string, string>;
  updatedAt: string;
};

type TreeItem = {
  name: string;
  path: string;
  type: "directory" | "file";
  size: number | null;
  updatedAt: string;
  previewable: boolean;
};

type ApiItem = {
  id: string;
  projectName: string;
  method: string;
  route: string;
  source: string;
  callableUrl: string;
};

type EventItem = {
  projectName: string;
  path: string;
  updatedAt: string;
  size: number;
};

const DEFAULT_SERVER = "http://127.0.0.1:4788";
const TABS = ["项目", "文件", "接口", "通知", "功能"] as const;

export default function Index() {
  const colorScheme = useColorScheme();
  const dark = colorScheme === "dark";
  const theme = useMemo(() => makeTheme(dark), [dark]);

  const [serverUrl, setServerUrl] = useState(DEFAULT_SERVER);
  const [activeTab, setActiveTab] = useState<(typeof TABS)[number]>("项目");
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const [pathStack, setPathStack] = useState<string[]>([""]);
  const [treeItems, setTreeItems] = useState<TreeItem[]>([]);
  const [filePreview, setFilePreview] = useState<{ path: string; content: string } | null>(null);
  const [apis, setApis] = useState<ApiItem[]>([]);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [manualUrl, setManualUrl] = useState("http://localhost:3000/health");
  const [proxyResult, setProxyResult] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const currentPath = pathStack[pathStack.length - 1] ?? "";

  async function api<T>(path: string, init?: RequestInit): Promise<T> {
    const response = await fetch(`${serverUrl}${path}`, init);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error ?? "Request failed");
    return data as T;
  }

  async function refreshProjects() {
    setLoading(true);
    setError("");
    try {
      const data = await api<{ projects: Project[] }>("/projects");
      setProjects(data.projects);
      setSelectedProject((current) => current ?? data.projects[0] ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }

  async function refreshTree(project = selectedProject, nextPath = currentPath) {
    if (!project) return;
    setLoading(true);
    setError("");
    setFilePreview(null);
    try {
      const data = await api<{ items: TreeItem[] }>(`/tree?project=${encodeURIComponent(project.id)}&path=${encodeURIComponent(nextPath)}`);
      setTreeItems(data.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }

  async function openFile(item: TreeItem) {
    if (!selectedProject) return;
    if (!item.previewable) {
      Alert.alert("无法预览", "这个文件太大或不是文本文件。");
      return;
    }
    setLoading(true);
    try {
      const data = await api<{ path: string; content: string }>(`/file?project=${encodeURIComponent(selectedProject.id)}&path=${encodeURIComponent(item.path)}`);
      setFilePreview(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }

  async function refreshApis() {
    setLoading(true);
    setError("");
    try {
      const data = await api<{ apis: ApiItem[] }>("/apis");
      setApis(data.apis);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }

  async function refreshEvents() {
    setLoading(true);
    setError("");
    try {
      const data = await api<{ events: EventItem[] }>("/events");
      setEvents(data.events);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }

  async function callUrl(url: string) {
    setLoading(true);
    setProxyResult("");
    try {
      const data = await api<{ status: number; durationMs: number; body: string }>("/proxy", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ method: "GET", url }),
      });
      setProxyResult(`HTTP ${data.status} · ${data.durationMs}ms\n\n${data.body}`);
      setActiveTab("接口");
    } catch (err) {
      setProxyResult(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }

  async function scheduleReminder() {
    const permission = await Notifications.requestPermissionsAsync();
    if (!permission.granted) {
      Alert.alert("通知未开启", "系统没有授予通知权限。");
      return;
    }
    await Notifications.scheduleNotificationAsync({
      content: {
        title: "ZHC 项目巡检",
        body: "打开 Companion 看看最近变更和接口状态。",
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 10 },
    });
    Alert.alert("已设置", "10 秒后会收到一个本地提醒。");
  }

  useEffect(() => {
    refreshProjects();
  }, []);

  useEffect(() => {
    if (selectedProject) refreshTree(selectedProject, "");
  }, [selectedProject?.id]);

  const styles = useMemo(() => createStyles(theme), [theme]);

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>ZHC Companion</Text>
          <Text style={styles.subtitle}>本地项目中控台</Text>
        </View>
        <Pressable style={styles.iconButton} onPress={refreshProjects}>
          <Ionicons name="refresh" size={20} color={theme.text} />
        </Pressable>
      </View>

      <View style={styles.serverBox}>
        <Ionicons name="radio" size={18} color={theme.muted} />
        <TextInput value={serverUrl} onChangeText={setServerUrl} autoCapitalize="none" style={styles.serverInput} />
      </View>

      <View style={styles.tabs}>
        {TABS.map((tab) => (
          <Pressable key={tab} onPress={() => setActiveTab(tab)} style={[styles.tab, activeTab === tab && styles.tabActive]}>
            <Text style={[styles.tabText, activeTab === tab && styles.tabTextActive]}>{tab}</Text>
          </Pressable>
        ))}
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}
      {loading ? <ActivityIndicator style={styles.loader} /> : null}

      {activeTab === "项目" && (
        <FlatList
          data={projects}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => (
            <Pressable
              style={[styles.panel, selectedProject?.id === item.id && styles.panelSelected]}
              onPress={() => {
                setSelectedProject(item);
                setActiveTab("文件");
                setPathStack([""]);
              }}
            >
              <View style={styles.rowBetween}>
                <Text style={styles.panelTitle}>{item.name}</Text>
                <Ionicons name="chevron-forward" size={18} color={theme.muted} />
              </View>
              <Text style={styles.monoSmall}>{item.path}</Text>
              <View style={styles.tagRow}>
                {item.tags.map((tag) => (
                  <Text key={tag} style={styles.tag}>{tag}</Text>
                ))}
              </View>
              {Object.keys(item.scripts).length ? <Text style={styles.muted}>npm scripts: {Object.keys(item.scripts).slice(0, 5).join(", ")}</Text> : null}
            </Pressable>
          )}
        />
      )}

      {activeTab === "文件" && (
        <View style={styles.fill}>
          <View style={styles.toolbar}>
            <Pressable style={styles.smallButton} onPress={() => pathStack.length > 1 && setPathStack((stack) => stack.slice(0, -1))}>
              <Ionicons name="arrow-back" size={18} color={theme.text} />
            </Pressable>
            <Text style={styles.toolbarTitle} numberOfLines={1}>{selectedProject?.name ?? "未选择"} / {currentPath || "."}</Text>
            <Pressable style={styles.smallButton} onPress={() => refreshTree()}>
              <Ionicons name="reload" size={18} color={theme.text} />
            </Pressable>
          </View>
          {filePreview ? (
            <ScrollView style={styles.preview}>
              <Pressable style={styles.closePreview} onPress={() => setFilePreview(null)}>
                <Ionicons name="close" size={18} color={theme.text} />
              </Pressable>
              <Text style={styles.previewTitle}>{filePreview.path}</Text>
              <Text selectable style={styles.code}>{filePreview.content}</Text>
            </ScrollView>
          ) : (
            <FlatList
              data={treeItems}
              keyExtractor={(item) => item.path}
              contentContainerStyle={styles.list}
              renderItem={({ item }) => (
                <Pressable
                  style={styles.fileRow}
                  onPress={() => {
                    if (item.type === "directory") {
                      setPathStack((stack) => [...stack, item.path]);
                      refreshTree(selectedProject, item.path);
                    } else {
                      openFile(item);
                    }
                  }}
                >
                  <Ionicons name={item.type === "directory" ? "folder" : "document-text"} size={20} color={item.type === "directory" ? theme.accent : theme.muted} />
                  <View style={styles.fileText}>
                    <Text style={styles.fileName}>{item.name}</Text>
                    <Text style={styles.muted}>{new Date(item.updatedAt).toLocaleString()}</Text>
                  </View>
                </Pressable>
              )}
            />
          )}
        </View>
      )}

      {activeTab === "接口" && (
        <ScrollView contentContainerStyle={styles.list}>
          <View style={styles.panel}>
            <Text style={styles.panelTitle}>手动调用</Text>
            <TextInput value={manualUrl} onChangeText={setManualUrl} autoCapitalize="none" style={styles.input} />
            <Pressable style={styles.primaryButton} onPress={() => callUrl(manualUrl)}>
              <Ionicons name="send" size={18} color="#ffffff" />
              <Text style={styles.primaryButtonText}>GET</Text>
            </Pressable>
            {proxyResult ? <Text selectable style={styles.result}>{proxyResult}</Text> : null}
          </View>
          <Pressable style={styles.secondaryButton} onPress={refreshApis}>
            <Ionicons name="scan" size={18} color={theme.text} />
            <Text style={styles.secondaryButtonText}>扫描项目接口</Text>
          </Pressable>
          {apis.map((item) => (
            <Pressable key={item.id} style={styles.panel} onPress={() => callUrl(item.callableUrl)}>
              <View style={styles.rowBetween}>
                <Text style={styles.method}>{item.method}</Text>
                <Text style={styles.muted}>{item.projectName}</Text>
              </View>
              <Text style={styles.panelTitle}>{item.route}</Text>
              <Text style={styles.monoSmall}>{item.source}</Text>
            </Pressable>
          ))}
        </ScrollView>
      )}

      {activeTab === "通知" && (
        <ScrollView contentContainerStyle={styles.list}>
          <Pressable style={styles.primaryButton} onPress={scheduleReminder}>
            <Ionicons name="notifications" size={18} color="#ffffff" />
            <Text style={styles.primaryButtonText}>测试本地提醒</Text>
          </Pressable>
          <Pressable style={styles.secondaryButton} onPress={refreshEvents}>
            <Ionicons name="time" size={18} color={theme.text} />
            <Text style={styles.secondaryButtonText}>刷新最近变更</Text>
          </Pressable>
          {events.map((item) => (
            <View key={`${item.projectName}:${item.path}`} style={styles.fileRow}>
              <Ionicons name="flash" size={19} color={theme.accent} />
              <View style={styles.fileText}>
                <Text style={styles.fileName}>{item.projectName} / {item.path}</Text>
                <Text style={styles.muted}>{new Date(item.updatedAt).toLocaleString()} · {Math.round(item.size / 1024)} KB</Text>
              </View>
            </View>
          ))}
        </ScrollView>
      )}

      {activeTab === "功能" && (
        <ScrollView contentContainerStyle={styles.list}>
          {[
            ["运行状态", "项目健康检查、端口占用、最近日志尾部预览。"],
            ["接口收藏", "把常用接口保存成请求集合，支持 headers/body。"],
            ["实验看板", "读取 mini-transformer 的实验结果、loss 曲线和 checkpoint 信息。"],
            ["量化监控", "读取 quant-system 的 results/logs，展示策略收益和错误提醒。"],
            ["远程命令", "受控执行 npm scripts 或 Python 脚本，手机上一键启动服务。"],
            ["真正推送", "后续可以接入 Expo Push 或局域网 WebSocket，实现服务异常即时通知。"],
          ].map(([title, body]) => (
            <View key={title} style={styles.panel}>
              <Text style={styles.panelTitle}>{title}</Text>
              <Text style={styles.muted}>{body}</Text>
            </View>
          ))}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

function makeTheme(dark: boolean) {
  return {
    background: dark ? "#0f172a" : "#f6f7fb",
    surface: dark ? "#172033" : "#ffffff",
    border: dark ? "#26344f" : "#dce2ea",
    text: dark ? "#f8fafc" : "#111827",
    muted: dark ? "#a9b4c7" : "#64748b",
    accent: "#0f9f6e",
    selected: dark ? "#193527" : "#e8f7ef",
    danger: "#dc2626",
    input: dark ? "#111827" : "#f8fafc",
  };
}

function createStyles(theme: ReturnType<typeof makeTheme>) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: theme.background },
    header: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 10, flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
    title: { color: theme.text, fontSize: 25, fontWeight: "800" },
    subtitle: { color: theme.muted, fontSize: 13, marginTop: 2 },
    iconButton: { width: 40, height: 40, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: theme.border, borderRadius: 8, backgroundColor: theme.surface },
    serverBox: { marginHorizontal: 16, marginBottom: 10, paddingHorizontal: 12, height: 44, borderRadius: 8, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.surface, flexDirection: "row", alignItems: "center", gap: 8 },
    serverInput: { flex: 1, color: theme.text, fontSize: 13 },
    tabs: { flexDirection: "row", gap: 6, paddingHorizontal: 16, marginBottom: 10 },
    tab: { flex: 1, height: 36, borderRadius: 8, alignItems: "center", justifyContent: "center", backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border },
    tabActive: { backgroundColor: theme.text, borderColor: theme.text },
    tabText: { color: theme.muted, fontSize: 13, fontWeight: "700" },
    tabTextActive: { color: theme.background },
    loader: { marginVertical: 6 },
    error: { marginHorizontal: 16, marginBottom: 8, color: theme.danger },
    fill: { flex: 1 },
    list: { paddingHorizontal: 16, paddingBottom: 28, gap: 10 },
    panel: { borderRadius: 8, padding: 14, backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, gap: 8 },
    panelSelected: { backgroundColor: theme.selected, borderColor: theme.accent },
    panelTitle: { color: theme.text, fontSize: 17, fontWeight: "800" },
    muted: { color: theme.muted, fontSize: 12, lineHeight: 17 },
    monoSmall: { color: theme.muted, fontSize: 12, fontFamily: "monospace" },
    rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
    tagRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
    tag: { color: theme.accent, borderColor: theme.accent, borderWidth: 1, borderRadius: 6, paddingHorizontal: 7, paddingVertical: 2, fontSize: 12, fontWeight: "700" },
    toolbar: { marginHorizontal: 16, marginBottom: 10, flexDirection: "row", alignItems: "center", gap: 8 },
    toolbarTitle: { flex: 1, color: theme.text, fontSize: 14, fontWeight: "800" },
    smallButton: { width: 36, height: 36, alignItems: "center", justifyContent: "center", backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, borderRadius: 8 },
    fileRow: { padding: 12, borderRadius: 8, backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, flexDirection: "row", alignItems: "center", gap: 10 },
    fileText: { flex: 1, gap: 2 },
    fileName: { color: theme.text, fontSize: 14, fontWeight: "700" },
    preview: { marginHorizontal: 16, padding: 14, borderRadius: 8, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.surface },
    closePreview: { alignSelf: "flex-end", width: 34, height: 34, alignItems: "center", justifyContent: "center" },
    previewTitle: { color: theme.text, fontSize: 16, fontWeight: "800", marginBottom: 10 },
    code: { color: theme.text, fontSize: 12, lineHeight: 18, fontFamily: "monospace" },
    input: { minHeight: 42, borderRadius: 8, borderWidth: 1, borderColor: theme.border, paddingHorizontal: 12, color: theme.text, backgroundColor: theme.input },
    primaryButton: { minHeight: 44, borderRadius: 8, backgroundColor: theme.accent, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 12 },
    primaryButtonText: { color: "#ffffff", fontWeight: "800" },
    secondaryButton: { minHeight: 44, borderRadius: 8, backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 12 },
    secondaryButtonText: { color: theme.text, fontWeight: "800" },
    result: { marginTop: 8, padding: 10, borderRadius: 8, color: theme.text, backgroundColor: theme.input, fontFamily: "monospace", fontSize: 12, lineHeight: 18 },
    method: { color: theme.accent, fontWeight: "900" },
  });
}
