plugins {
    alias(libs.plugins.kotlin.multiplatform)
    alias(libs.plugins.android.kmp.library)
    alias(libs.plugins.kotlin.serialization)
    alias(libs.plugins.compose.compiler)
    alias(libs.plugins.compose.multiplatform)
}

// The iOS entry point's settings from gradle.properties (Android's come from
// BuildConfig): the Glorp API's address, for problem reports and settings sync.
val generateIosBuild by tasks.registering {
    val apiUrl = providers.gradleProperty("glorp.apiUrl").orElse("")
    val out = layout.buildDirectory.dir("generated/iosBuild/kotlin")
    inputs.property("apiUrl", apiUrl)
    outputs.dir(out)
    doLast {
        val dir = out.get().asFile.resolve("io/github/strawwaffle/glorp").apply { mkdirs() }
        dir.resolve("IosBuild.kt").writeText(
            """
            |// Generated from gradle.properties. Do not edit.
            |package io.github.strawwaffle.glorp
            |
            |internal object IosBuild {
            |    const val API_URL: String = "${apiUrl.get()}"
            |}
            |""".trimMargin(),
        )
    }
}

// The upload hosts (pages/upload-hosts.json, shared with the userscript and DGG DVR) built into
// the app as a Kotlin string, read the same way on every platform; its test cases go to the tests.
fun generatedJson(name: String, source: String, constant: String, sourceSet: String) = tasks.registering {
    val input = rootProject.layout.projectDirectory.file(source)
    val out = layout.buildDirectory.dir("generated/$sourceSet/kotlin")
    inputs.file(input)
    outputs.dir(out)
    doLast {
        // The file as a Kotlin string literal.
        val literal = buildString {
            append('"')
            for (c in input.asFile.readText()) when (c) {
                '\\' -> append("\\\\")
                '"' -> append("\\\"")
                '$' -> append("\\$")
                '\n' -> append("\\n")
                '\r' -> append("\\r")
                '\t' -> append("\\t")
                else -> append(c)
            }
            append('"')
        }
        val dir = out.get().asFile.resolve("io/github/strawwaffle/glorp/upload").apply { mkdirs() }
        dir.resolve("$name.kt").writeText(
            "// Generated from $source at build time. Do not edit.\n" +
                "package io.github.strawwaffle.glorp.upload\n\n" +
                "internal val $constant: String = $literal\n",
        )
    }
}

val generateUploadHosts by generatedJson("UploadHostsFile", "pages/upload-hosts.json", "UPLOAD_HOSTS_JSON", "uploadHosts")
val generateUploadHostFixtures by generatedJson("UploadHostFixtures", "pages/upload-hosts.fixtures.json", "UPLOAD_HOST_FIXTURES_JSON", "uploadHostFixtures")

kotlin {
    android {
        namespace = "io.github.strawwaffle.glorp.shared"
        compileSdk = 37
        minSdk = 26
        withHostTestBuilder {}
        // The bundled font (composeResources/font).
        androidResources { enable = true }
    }

    listOf(iosArm64(), iosSimulatorArm64()).forEach { target ->
        target.binaries.framework {
            baseName = "Shared"
            isStatic = true
        }
    }

    sourceSets {
        commonMain {
            kotlin.srcDir(generateUploadHosts)
        }
        commonTest {
            kotlin.srcDir(generateUploadHostFixtures)
        }
        commonMain.dependencies {
            implementation(libs.compose.runtime)
            implementation(libs.compose.foundation)
            implementation(libs.compose.ui)
            implementation(libs.compose.material3)
            implementation(libs.compose.resources)
            implementation(libs.lifecycle.viewmodel.compose)
            implementation(libs.lifecycle.runtime.compose)
            implementation(libs.coroutines.core)
            implementation(libs.serialization.json)
            implementation(libs.ktor.client.core)
            implementation(libs.ktor.client.websockets)
            implementation(libs.coil.compose)
            implementation(libs.coil.network.ktor)
            implementation(libs.okio)
            implementation(project(":grayjay"))
        }
        androidMain.dependencies {
            implementation(libs.ktor.client.okhttp)
            implementation(libs.coil.gif)
            implementation(libs.avif)
            implementation(libs.media3.exoplayer)
            implementation(libs.media3.hls)
            implementation(libs.media3.dash)
            implementation(libs.media3.ui)
            implementation(libs.media3.session)
            implementation(libs.activity.compose)
            implementation(libs.webkit)
        }
        iosMain {
            kotlin.srcDir(generateIosBuild)
        }
        iosMain.dependencies {
            implementation(libs.ktor.client.darwin)
        }
        commonTest.dependencies {
            implementation(libs.kotlin.test)
            implementation(libs.coroutines.test)
            implementation(libs.ktor.client.mock)
        }
    }
}

compose.resources {
    packageOfResClass = "io.github.strawwaffle.glorp.resources"
}

// The Android build alone doesn't notice JVM- or Android-only APIs in commonMain.
// Compiling the common and iOS metadata does, on any host (iOS itself builds only on a Mac),
// so the host tests compile them first.
tasks.matching { it.name == "testAndroidHostTest" }.configureEach {
    dependsOn("compileCommonMainKotlinMetadata", "compileIosMainKotlinMetadata")
}

// The real-stylesheet check runs only when given a saved copy:
// ./gradlew :shared:testAndroidHostTest -Pglorp.emotes=<dir with emotes.css and emotes.json>
tasks.withType<Test>().configureEach {
    (findProperty("glorp.emotes") as String?)?.let { systemProperty("glorp.emotes", it) }
}
