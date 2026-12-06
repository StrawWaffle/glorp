package io.github.strawwaffle.glorp.update

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

class UpdatesTest {
    @Test
    fun comparesVersions() {
        assertTrue(isNewer("0.2.0", "0.1.0"))
        assertTrue(isNewer("0.10.0", "0.9.3"))
        assertTrue(isNewer("1.0", "0.99.99"))
        assertFalse(isNewer("0.1.0", "0.1.0"))
        assertFalse(isNewer("0.1.0", "0.2.0"))
        assertFalse(isNewer("0.1.0", "0.1.0-dev"))
    }

    private val index = "https://strawwaffle.dev/dl/glorp/releases.json"

    @Test
    fun readsAReleaseAndItsChecksum() {
        val digest = "A".repeat(64)
        val json = """{"schema":1,"future":{"x":1},"releases":[{"version":"0.2.0","tag":"v0.2.0","date":"2026-12-06","notes":"n",
            "android":{"apk":"glorp-0.2.0.apk","size":10,"sha256":"$digest","mapping":"mapping-glorp-0.2.0.txt"},
            "ios":{"ipa":"Glorp-0.2.0.ipa"}}]}"""
        val release = newestRelease(json, index, tests = false)!!
        assertEquals("0.2.0", release.version)
        assertEquals("https://strawwaffle.dev/dl/glorp/glorp-0.2.0.apk", release.apkUrl)
        assertEquals("a".repeat(64), release.sha256)
    }

    @Test
    fun skipsTestVersionsAndReleasesWithoutAnApkOrChecksum() {
        val sha = "a".repeat(64)
        assertNull(newestRelease("""{"releases":[{"version":"1","prerelease":true,"android":{"apk":"glorp-1.apk","sha256":"$sha"}}]}""", index, tests = false))
        assertNull(newestRelease("""{"releases":[{"version":"1","ios":{"ipa":"x.ipa"}}]}""", index, tests = false))
        assertNull(newestRelease("""{"releases":[{"version":"1","android":{"apk":"glorp-1.apk","sha256":"nope"}}]}""", index, tests = false))
        assertNull(newestRelease("""{"releases":[{"version":"1","android":{"apk":"http://x/glorp-1.apk","sha256":"$sha"}}]}""", index, tests = false))
        assertNull(newestRelease("""{"releases":[{"version":"1","android":{"apk":"../glorp-1.apk","sha256":"$sha"}}]}""", index, tests = false))
        assertEquals(
            "https://example.org/glorp-1.apk",
            newestRelease("""{"releases":[{"version":"1","android":{"apk":"https://example.org/glorp-1.apk","sha256":"$sha"}}]}""", index, tests = false)?.apkUrl,
        )
        assertNull(newestRelease("""{"releases":[]}""", index, tests = false))
    }

    @Test
    fun testVersionsComeBeforeTheirRelease() {
        assertTrue(isNewer("0.1.23-test.1", "0.1.22"))
        assertTrue(isNewer("0.1.23-test.2", "0.1.23-test.1"))
        assertTrue(isNewer("0.1.23-test.10", "0.1.23-test.9"))
        assertTrue(isNewer("0.1.23", "0.1.23-test.4"))
        assertFalse(isNewer("0.1.23-test.4", "0.1.23"))
        assertFalse(isNewer("0.1.22", "0.1.23-test.1"))
    }

    @Test
    fun theNewestOfAListIncludesTestVersionsWhenAsked() {
        fun release(v: String, pre: Boolean) =
            """{"version":"$v","prerelease":$pre,"android":{"apk":"glorp-$v.apk","sha256":"${"c".repeat(64)}"}}"""
        // Whatever order the list is in.
        val list = """{"releases":[""" + listOf(
            release("0.1.22", pre = false),
            release("0.1.23-test.2", pre = true),
            release("0.1.21", pre = false),
            release("0.1.23-test.1", pre = true),
        ).joinToString(",") + "]}"
        assertEquals("0.1.23-test.2", newestRelease(list, index, tests = true)?.version)
        assertEquals("0.1.22", newestRelease(list, index, tests = false)?.version)
    }
}
