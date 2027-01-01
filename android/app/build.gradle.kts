import groovy.json.JsonSlurper

plugins { id("com.android.application") version "9.5.3" }

// The version of the app is only written in package.json. 1.2.3 gives the code 10203.
val appVersion = (JsonSlurper().parse(file("../../package.json")) as Map<*, *>)["version"] as String
val (major, minor, patch) = appVersion.substringBefore('-').split('.').map(String::toInt)

// Without this key (see docs/releasing.md), the app is signed with the debug one: fine to try it, not to publish it.
val keystore: String? = System.getenv("ANDROID_KEYSTORE")

android {
    namespace = "ch.jrmy.poplaxy"
    compileSdk = 37
    defaultConfig {
        applicationId = "ch.jrmy.poplaxy"
        minSdk = 24
        targetSdk = 36
        versionCode = major * 10_000 + minor * 100 + patch
        versionName = appVersion
    }
    signingConfigs {
        if (keystore != null) {
            create("release") {
                storeFile = file(keystore)
                storePassword = System.getenv("ANDROID_KEYSTORE_PASSWORD")
                keyAlias = System.getenv("ANDROID_KEY_ALIAS")
                keyPassword = System.getenv("ANDROID_KEY_PASSWORD") ?: storePassword
            }
        }
    }
    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard.pro")
            signingConfig = signingConfigs.getByName(if (keystore == null) "debug" else "release")
        }
    }
    sourceSets["main"].assets.srcDir("../../dist") // interface built by `vite build`
}

dependencies {
    implementation("androidx.core:core:1.20.0") // the one Media3 brings
    implementation("androidx.webkit:webkit:1.18.0")
    implementation("androidx.media3:media3-exoplayer:1.11.2")
    implementation("androidx.media3:media3-exoplayer-hls:1.11.2")
    implementation("androidx.media3:media3-exoplayer-dash:1.11.2")
    implementation("androidx.media3:media3-ui:1.11.2")
    implementation("org.jellyfin.media3:media3-ffmpeg-decoder:1.9.0+1") // AC3, DTS and TrueHD, which many phones cannot decode
    testImplementation("junit:junit:4.13.2")
}
