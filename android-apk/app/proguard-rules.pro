# Règles ProGuard (aucun code JavaScript embarqué à obfusquer)
-keepclassmembers class com.tuyauterie.pro3d.MainActivity$AndroidBridge {
    @android.webkit.JavascriptInterface <methods>;
}
