package io.github.strawwaffle.glorp.upload

import io.github.strawwaffle.glorp.auth.MemorySecretStore
import io.github.strawwaffle.glorp.chat.MemoryChatPrefs
import io.github.strawwaffle.glorp.ui.canDeleteHere
import io.github.strawwaffle.glorp.ui.uploadFate
import io.ktor.client.HttpClient
import io.ktor.client.engine.mock.MockEngine
import io.ktor.client.engine.mock.respond
import io.ktor.client.engine.mock.toByteArray
import io.ktor.client.request.HttpRequestData
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpMethod
import io.ktor.http.HttpStatusCode
import io.ktor.http.headersOf
import kotlinx.coroutines.test.runTest
import kotlin.test.Test
import kotlin.test.assertContentEquals
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** Host headers, the `put` flow, delete secrets and deleting with them. Nothing reaches a real host. */
class HostFlowsTest {
    private fun host(id: String) = BUILT_IN_HOSTS.first { it.id == id }

    private val imgfishAnswer =
        """{"link":"https://img.fish/Ab12Cd34.png","destroy":"https://img.fish/destroy/0123456789abcdef"}"""
    private val puticuAnswer =
        """{"delete_key":"k3y","url":"https://put.icu/f34h4iu.png","direct_url":"https://put.icu/s/f34h4iu.png"}"""

    /** A host that takes the upload with [answer] and says the copy is [size] bytes; every request lands in [seen] with its body. */
    private fun fakeHost(answer: String, size: Int, seen: MutableList<Pair<HttpRequestData, ByteArray>>) = HttpClient(
        MockEngine { request ->
            val body = if (request.method == HttpMethod.Get) ByteArray(0) else request.body.toByteArray()
            seen += request to body
            if (request.method == HttpMethod.Get) respond("", HttpStatusCode.OK, headersOf(HttpHeaders.ContentLength, "$size"))
            else respond(answer, HttpStatusCode.OK)
        },
    )

    @Test
    fun theFileNamesEachProjectsDefault() {
        assertEquals("imgfish", DEFAULT_HOST)
        assertEquals("imgfish", UploadHosts(MemoryChatPrefs()).default.id)
        assertEquals("imgfish", UploadSettings(MemoryChatPrefs()).host.id)
        // The default switched off: the first host that's still usable.
        val prefs = MemoryChatPrefs().apply { put("upload-hosts-switches", """{"imgfish":{"off":true}}""") }
        assertEquals("kappa", UploadHosts(prefs).default.id)
        assertEquals("kappa", UploadSettings(prefs).host.id)
    }

    @Test
    fun aFormUploadSendsTheHostsHeaders() = runTest {
        val seen = mutableListOf<Pair<HttpRequestData, ByteArray>>()
        val picture = Stripped(ByteArray(50) { 3 }, PictureFormat.Png, 1, 1, 1, Removed())
        val up = uploadToHost(fakeHost(imgfishAnswer, 50, seen), host("imgfish"), null, picture) {}
        assertEquals("https://img.fish/Ab12Cd34.png", up.link)
        assertEquals("https://img.fish/destroy/0123456789abcdef", up.delete?.secret)
        val (post, body) = seen.first()
        assertEquals(HttpMethod.Post, post.method)
        assertEquals("https://img.fish/up", post.url.toString())
        assertEquals("application/json", post.headers[HttpHeaders.Accept])
        assertTrue("name=\"file\"" in body.decodeToString() || "name=file" in body.decodeToString(), body.decodeToString())
        // The after-upload check is a plain GET of the link, with none of the upload's headers.
        assertEquals(HttpMethod.Get, seen[1].first.method)
        assertEquals("https://img.fish/Ab12Cd34.png", seen[1].first.url.toString())
        assertNull(seen[1].first.headers["Linx-Randomize"])

        // A host without headers sends none of its own.
        val nuuls = mutableListOf<Pair<HttpRequestData, ByteArray>>()
        uploadToHost(fakeHost("https://i.nuuls.com/Fv8po.png", 50, nuuls), host("nuuls"), null, picture) {}
        assertNull(nuuls.first().first.headers["Linx-Randomize"])
        assertTrue("name=\"attachment\"" in nuuls.first().second.decodeToString())
        assertNull(uploadToHost(fakeHost("https://i.nuuls.com/Fv8po.png", 50, nuuls), host("nuuls"), null, picture) {}.delete)
    }

    @Test
    fun aPutUploadSendsTheRawBytesHeadersAndExpiry() = runTest {
        val seen = mutableListOf<Pair<HttpRequestData, ByteArray>>()
        val bytes = ByteArray(200) { (it * 7).toByte() }
        val picture = Stripped(bytes, PictureFormat.Jpeg, 1, 1, 1, Removed())
        val puticu = host("puticu")
        var last = 0f
        val up = uploadToHost(fakeHost(puticuAnswer, 200, seen), puticu, puticu.expiry("43200"), picture) { last = it }
        assertEquals("https://put.icu/s/f34h4iu.png", up.link)
        assertEquals("k3y", up.delete?.secret)
        assertEquals("https://put.icu/f34h4iu.png", up.delete?.page)
        val (put, body) = seen.first()
        assertEquals(HttpMethod.Put, put.method)
        assertEquals("https://put.icu/upload/", put.url.toString())
        assertContentEquals(bytes, body, "the picture's bytes as they are, no form around them")
        assertEquals("image/jpeg", put.body.contentType?.toString())
        assertEquals("application/json", put.headers[HttpHeaders.Accept])
        assertEquals("yes", put.headers["Linx-Randomize"])
        assertEquals("43200", put.headers["Linx-Expiry"])
        assertFalse(put.headers[HttpHeaders.UserAgent].orEmpty().contains("Glorp"))
        assertTrue(last in 0f..1f)
        // The after-upload check applies here too.
        assertEquals(HttpMethod.Get, seen[1].first.method)
        assertEquals("https://put.icu/s/f34h4iu.png", seen[1].first.url.toString())
        val broken = assertFailsWith<UploadFailed> { uploadToHost(fakeHost(puticuAnswer, 0, seen), puticu, null, picture) {} }
        assertEquals(FailKind.Broken, broken.kind)
        // No time picked: the host's default.
        val again = mutableListOf<Pair<HttpRequestData, ByteArray>>()
        uploadToHost(fakeHost(puticuAnswer, 200, again), puticu, null, picture) {}
        assertEquals("86400", again.first().first.headers["Linx-Expiry"])
        // An answer that isn't its own link fails as for form hosts.
        val wrong = assertFailsWith<UploadFailed> { uploadToHost(fakeHost("""{"direct_url":"https://evil.example/s/a.png"}""", 200, again), puticu, null, picture) {} }
        assertEquals(FailKind.NotOurs, wrong.kind)
        // An account key is never sent to a put host.
        val key = mutableListOf<Pair<HttpRequestData, ByteArray>>()
        assertFalse(uploadToHost(fakeHost(puticuAnswer, 200, key), puticu, null, picture, "a1B2c3D4e5F6g7H8") {}.withAccount)
    }

    @Test
    fun deleteSecretsAreReadOnlyWhenSafe() {
        val imgfish = host("imgfish")
        val link = "https://img.fish/Ab12Cd34.png"
        assertEquals("https://img.fish/destroy/0123456789abcdef", readDelete(imgfish, imgfishAnswer, link)?.secret)
        // A delete link elsewhere, or not https, isn't kept.
        assertNull(readDelete(imgfish, """{"link":"$link","destroy":"https://evil.example/destroy/x"}""", link))
        assertNull(readDelete(imgfish, """{"link":"$link","destroy":"http://img.fish/destroy/x"}""", link))
        assertNull(readDelete(imgfish, """{"link":"$link"}""", link))
        val puticu = host("puticu")
        val direct = "https://put.icu/s/f34h4iu.png"
        assertNull(readDelete(puticu, """{"delete_key":"k3y","url":"https://evil.example/f34h4iu.png"}""", direct), "page link not its own")
        assertNull(readDelete(puticu, """{"delete_key":"k 3y","url":"https://put.icu/f34h4iu.png"}""", direct))
        // No page link in the answer: the link itself.
        assertEquals(direct, readDelete(puticu, """{"delete_key":"k3y"}""", direct)?.page)
        assertNull(readDelete(host("nuuls"), imgfishAnswer, "https://i.nuuls.com/a.png"))
        // The log line for a bad answer leaves the secret out.
        assertFalse(answerForLog(imgfish, imgfishAnswer).contains("0123456789abcdef"))
        assertFalse(answerForLog(imgfish, imgfishAnswer.replace("/", "\\/")).contains("0123456789abcdef"))
        assertFalse(answerForLog(puticu, puticuAnswer).contains("k3y"))
    }

    private fun deleter(seen: MutableList<HttpRequestData>, status: HttpStatusCode = HttpStatusCode.OK) =
        HttpClient(MockEngine { request -> seen += request; respond("", status) })

    @Test
    fun aUrlDeleteRequestsTheStoredLinkOnItsHostsOnly() = runTest {
        val seen = mutableListOf<HttpRequestData>()
        val imgfish = host("imgfish")
        deleteWithSecret(deleter(seen), imgfish, DeleteSecret("https://img.fish/destroy/0123456789abcdef"))
        assertEquals(HttpMethod.Get, seen.single().method)
        assertEquals("https://img.fish/destroy/0123456789abcdef", seen.single().url.toString())
        assertNull(seen.single().headers[HttpHeaders.Cookie])

        // Not there any more: taken as already gone.
        deleteWithSecret(deleter(seen, HttpStatusCode.NotFound), imgfish, DeleteSecret("https://img.fish/destroy/0123456789abcdef"))
        val failed = assertFailsWith<UploadFailed> { deleteWithSecret(deleter(seen, HttpStatusCode.InternalServerError), imgfish, DeleteSecret("https://img.fish/destroy/0123456789abcdef")) }
        assertEquals("img.fish didn't delete it (HTTP 500)", failed.message)
        assertFalse(failed.message!!.contains("0123456789abcdef"))

        val before = seen.size
        for (bad in listOf("https://evil.example/destroy/x", "http://img.fish/destroy/x", "https://img.fish.evil.example/destroy/x", "https://img.fish/")) {
            assertFailsWith<UploadFailed>(bad) { deleteWithSecret(deleter(seen), imgfish, DeleteSecret(bad)) }
        }
        // A host without a delete, or switched off, sends nothing.
        assertFailsWith<UploadFailed> { deleteWithSecret(deleter(seen), host("nuuls"), DeleteSecret("https://i.nuuls.com/a.png")) }
        assertFailsWith<UploadFailed> { deleteWithSecret(deleter(seen), imgfish.copy(off = true), DeleteSecret("https://img.fish/destroy/x")) }
        assertEquals(before, seen.size, "nothing sent for those")
    }

    @Test
    fun aKeyDeleteSendsTheMethodAndHeaderToThePageLink() = runTest {
        val seen = mutableListOf<HttpRequestData>()
        val puticu = host("puticu")
        deleteWithSecret(deleter(seen), puticu, DeleteSecret("k3y", "https://put.icu/f34h4iu.png"))
        val request = seen.single()
        assertEquals(HttpMethod.Delete, request.method)
        assertEquals("https://put.icu/f34h4iu.png", request.url.toString())
        assertEquals("k3y", request.headers["Linx-Delete-Key"])
        assertNull(request.headers[HttpHeaders.Cookie])

        assertFailsWith<UploadFailed> { deleteWithSecret(deleter(seen, HttpStatusCode.Unauthorized), puticu, DeleteSecret("k3y", "https://put.icu/f34h4iu.png")) }
        deleteWithSecret(deleter(seen, HttpStatusCode.NotFound), puticu, DeleteSecret("k3y", "https://put.icu/f34h4iu.png"))
        val before = seen.size
        for (page in listOf("https://evil.example/f34h4iu.png", "http://put.icu/f34h4iu.png", null)) {
            assertFailsWith<UploadFailed>("$page") { deleteWithSecret(deleter(seen), puticu, DeleteSecret("k3y", page)) }
        }
        assertFailsWith<UploadFailed> { deleteWithSecret(deleter(seen), puticu, DeleteSecret("k3y\n", "https://put.icu/f34h4iu.png")) }
        assertEquals(before, seen.size, "nothing sent for those")
    }

    private val kappaAnswer =
        """{"id":"Ab12Cd","ext":".png","key":"AbCdEfGh12345678","link":"https://kappalol.com/Ab12Cd","delete":"https://kappalol.com/delete?AbCdEfGh12345678"}"""

    @Test
    fun aLinkWithoutExtensionGetsTheFilesOwn() = runTest {
        val seen = mutableListOf<Pair<HttpRequestData, ByteArray>>()
        val picture = Stripped(ByteArray(50) { 3 }, PictureFormat.Png, 1, 1, 1, Removed())
        val up = uploadToHost(fakeHost(kappaAnswer, 50, seen), host("kappa"), null, picture) {}
        assertEquals("https://kappalol.com/Ab12Cd.png", up.link)
        assertEquals("AbCdEfGh12345678", up.delete?.secret)
        assertEquals("https://kappalol.com/api/upload", seen[0].first.url.toString())
        // The copy is checked at the link that's handed out.
        assertEquals("https://kappalol.com/Ab12Cd.png", seen[1].first.url.toString())
        assertEquals("https://h/a.png", withExtension("https://h/a.png", "jpg"), "already has one")
        assertEquals("https://h/a.jpg", withExtension("https://h/a", "jpg"))
        assertEquals("https://h/a", withExtension("https://h/a", "../x"))
    }

    @Test
    fun aQueryDeleteSendsTheKeyInItsParameter() = runTest {
        val kappa = host("kappa")
        assertNull(readDelete(kappa, kappaAnswer.replace("AbCdEfGh12345678\",\"link", "Ab&x=1\",\"link"), "https://kappalol.com/Ab12Cd"))
        val seen = mutableListOf<HttpRequestData>()
        deleteWithSecret(deleter(seen), kappa, DeleteSecret("AbCdEfGh12345678"))
        val request = seen.single()
        assertEquals(HttpMethod.Get, request.method)
        assertEquals("https://kappalol.com/api/delete?key=AbCdEfGh12345678", request.url.toString())
        assertNull(request.headers[HttpHeaders.Cookie])
        val failed = assertFailsWith<UploadFailed> { deleteWithSecret(deleter(seen, HttpStatusCode.BadRequest), kappa, DeleteSecret("AbCdEfGh12345678")) }
        assertFalse(failed.message!!.contains("AbCdEfGh"))
        val before = seen.size
        for (bad in listOf("", "a b", "a&key=b", "a/../b")) {
            assertFailsWith<UploadFailed>(bad) { deleteWithSecret(deleter(seen), kappa, DeleteSecret(bad)) }
        }
        assertFailsWith<UploadFailed> { deleteWithSecret(deleter(seen), kappa.copy(delete = kappa.delete!!.copy(url = "http://kappalol.com/api/delete")), DeleteSecret("abc")) }
        assertEquals(before, seen.size, "nothing sent for those")
    }

    /** Prefs that remember every write. */
    private class RecordingPrefs : io.github.strawwaffle.glorp.chat.ChatPrefs {
        private val inner = MemoryChatPrefs()
        val written = mutableListOf<String?>()
        override fun get(key: String) = inner.get(key)
        override fun put(key: String, value: String?) {
            written += value
            inner.put(key, value)
        }
    }

    @Test
    fun secretsGoInTheSealedStoreAndOnlyAFlagInPrefs() {
        var clock = 1_000_000_000_000L
        val prefs = RecordingPrefs()
        val store = MemorySecretStore()
        val recent = RecentUploads(prefs, store) { clock }
        val puticu = host("puticu")
        val imgfish = host("imgfish")
        recent.add(puticu, Uploaded("https://put.icu/s/f34h4iu.png", delete = DeleteSecret("k3y", "https://put.icu/f34h4iu.png")), 3_600_000L, null)
        recent.add(imgfish, Uploaded("https://img.fish/Ab12Cd34.png", delete = DeleteSecret("https://img.fish/destroy/x")), null, null)
        recent.add(imgfish, Uploaded("https://img.fish/NoKey.png"), null, null)
        assertTrue(prefs.written.none { it?.contains("k3y") == true || it?.contains("destroy") == true }, "${prefs.written}")
        assertTrue(store.load()!!.contains("k3y"))
        val list = RecentUploads(prefs, store) { clock }.list
        assertEquals(listOf(false, true, true), list.map { it.hasSecret })
        val again = RecentUploads(prefs, store) { clock }
        assertEquals("k3y", again.deleteSecret("https://put.icu/s/f34h4iu.png")?.secret)
        assertEquals("https://put.icu/f34h4iu.png", again.deleteSecret("https://put.icu/s/f34h4iu.png")?.page)
        assertEquals("https://img.fish/destroy/x", again.deleteSecret("https://img.fish/Ab12Cd34.png")?.secret)
        assertNull(again.deleteSecret("https://img.fish/NoKey.png"))
        val at = list[0].at
        assertTrue(canDeleteHere(list[1], imgfish, keySet = false))
        assertTrue(canDeleteHere(list[2], puticu, keySet = false))
        assertFalse(canDeleteHere(list[0], imgfish, keySet = false), "no secret kept")
        assertEquals("Can't be deleted here: no delete key was kept for it", uploadFate(list[0], imgfish, at))
        assertEquals("Kept for an unknown time; you can delete it here", uploadFate(list[1], imgfish, at))
        assertTrue(uploadFate(list[2], puticu, at)!!.endsWith("; you can delete it sooner here"))

        // Deleted: the secret goes with it.
        again.markDeleted("https://img.fish/Ab12Cd34.png")
        assertFalse(store.load()!!.contains("destroy"))
        assertNull(again.deleteSecret("https://img.fish/Ab12Cd34.png"))
        assertFalse(canDeleteHere(again.list.first { it.deleted }, imgfish, keySet = false))
        // Expired: gone too, and the store empties.
        clock += 3_600_001L
        again.prune()
        assertNull(store.load())
        // Dropped off past MAX.
        val r = RecentUploads(MemoryChatPrefs(), store) { clock }
        r.add(imgfish, Uploaded("https://img.fish/first.png", delete = DeleteSecret("https://img.fish/destroy/first")), null, null)
        repeat(RecentUploads.MAX) { r.add(host("nuuls"), Uploaded("https://i.nuuls.com/n$it.png"), null, null) }
        assertNull(store.load())
        // Cleared.
        r.add(imgfish, Uploaded("https://img.fish/b.png", delete = DeleteSecret("https://img.fish/destroy/b")), null, null)
        r.clear()
        assertNull(store.load())
        // Without a store, nothing is kept and the row can't be deleted.
        val none = RecentUploads(MemoryChatPrefs())
        none.add(imgfish, Uploaded("https://img.fish/c.png", delete = DeleteSecret("https://img.fish/destroy/c")), null, null)
        assertFalse(none.list.single().hasSecret)
    }

    @Test
    fun orphanAndOldSecretsAreDroppedAtLaunch() {
        val store = MemorySecretStore("""{"https://img.fish/gone.png":{"s":"https://img.fish/destroy/g"},"https://femboy.beauty/a":"https://femboy.beauty/delete?k"}""")
        RecentUploads(MemoryChatPrefs(), store)
        assertNull(store.load())
    }
}
