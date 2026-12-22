plugins { id("com.android.application") version "9.5.3" }

android {
    namespace = "app.seance.tv"
    compileSdk = 37
    defaultConfig {
        applicationId = "app.seance.tv"
        minSdk = 24
        targetSdk = 36
        versionCode = 1
        versionName = "0.1.0"
    }
    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard.pro")
            // shortcut: signé avec la clé de debug pour s'installer directement, créer une vraie clé avant toute diffusion
            signingConfig = signingConfigs.getByName("debug")
        }
    }
    sourceSets["main"].assets.srcDir("../../dist") // interface produite par « vite build »
}

dependencies {
    implementation("androidx.webkit:webkit:1.18.0")
    implementation("androidx.media3:media3-exoplayer:1.11.2")
    implementation("androidx.media3:media3-exoplayer-hls:1.11.2")
    implementation("androidx.media3:media3-exoplayer-dash:1.11.2")
    implementation("androidx.media3:media3-ui:1.11.2")
}
