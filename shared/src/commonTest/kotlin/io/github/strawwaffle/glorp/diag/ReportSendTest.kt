package io.github.strawwaffle.glorp.diag

import io.ktor.client.HttpClient
import io.ktor.client.engine.mock.MockEngine
import io.ktor.client.engine.mock.respond
import io.ktor.client.engine.mock.toByteArray
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpMethod
import io.ktor.http.HttpStatusCode
import io.ktor.http.headersOf
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

class ReportSendTest {
    private val report = ProblemReport("Chat froze", "0.1.67", "Samsung Tab, Android 15 (API 35)", null, listOf("10:00:00 chat: connected"))
    private val json = headersOf(HttpHeaders.ContentType, "application/json")

    @Test
    fun postsTheReportAndReadsTheCode() = runTest {
        var method: HttpMethod? = null
        var path = ""
        var contentType: String? = null
        var body = ""
        val client = HttpClient(MockEngine { request ->
            method = request.method
            path = request.url.encodedPath
            contentType = request.body.contentType?.toString()
            body = request.body.toByteArray().decodeToString()
            respond("""{"code":"GLORP-7Q4KX2"}""", HttpStatusCode.OK, json)
        })
        val result = sendReport(client, "https://api.example/", report, nick = null)
        assertEquals(ReportResult.Sent("GLORP-7Q4KX2"), result)
        assertEquals(HttpMethod.Post, method)
        assertEquals("/report", path)
        assertTrue(contentType!!.startsWith("application/json"), contentType)
        val sent = Json.parseToJsonElement(body).jsonObject
        assertEquals("android", sent["app"]!!.jsonPrimitive.content)
        assertEquals("0.1.67", sent["version"]!!.jsonPrimitive.content)
        assertEquals("Samsung Tab, Android 15 (API 35)", sent["device"]!!.jsonPrimitive.content)
        assertEquals("Chat froze", sent["what"]!!.jsonPrimitive.content)
        assertEquals(report.details(), sent["details"]!!.jsonPrimitive.content)
        assertEquals(JsonNull, sent["nick"])
    }

    @Test
    fun theIPhoneBuildSaysSo() {
        val ios = ProblemReport("Chat froze", "0.1.67-b3", "iPhone15,2, iOS 18.1", null, emptyList(), app = "ios")
        assertEquals("ios", Json.parseToJsonElement(ios.requestJson(null)).jsonObject["app"]!!.jsonPrimitive.content)
    }

    @Test
    fun aDevBuildSaysSoInAShapeTheApiTakes() {
        val dev = ProblemReport("Chat froze", "0.1.70", "Samsung Tab", null, emptyList(), dev = true)
        assertEquals("0.1.70-dev", Json.parseToJsonElement(dev.requestJson(null)).jsonObject["version"]!!.jsonPrimitive.content)
        assertTrue("Glorp 0.1.70 (dev) on Samsung Tab" in dev.text(), dev.text())
        assertTrue("&version=0.1.70%20%28dev%29&" in dev.issueLink(), dev.issueLink())
        val test = ProblemReport("Chat froze", "0.1.69-test.3", "Samsung Tab", null, emptyList(), dev = true)
        assertEquals("0.1.69-test.3.dev", test.sentVersion)
        // A release's request is unchanged.
        assertEquals("0.1.67", Json.parseToJsonElement(report.requestJson(null)).jsonObject["version"]!!.jsonPrimitive.content)
        assertTrue("Glorp 0.1.67 on" in report.text())
    }

    @Test
    fun theNickGoesOnlyWhenAdded() {
        val sent = Json.parseToJsonElement(report.requestJson("  Glorpfan ")).jsonObject
        assertEquals("Glorpfan", sent["nick"]!!.jsonPrimitive.content)
        assertEquals(JsonNull, Json.parseToJsonElement(report.requestJson(" ")).jsonObject["nick"])
    }

    @Test
    fun fieldsAreCutToTheServersLimits() {
        val big = ProblemReport("w".repeat(5_000), "0.1.67", "d".repeat(300), null, List(10_000) { "10:00:00 chat: " + "x".repeat(40) })
        val sent = Json.parseToJsonElement(big.requestJson("n".repeat(50))).jsonObject
        assertEquals(4_000, sent["what"]!!.jsonPrimitive.content.length)
        assertEquals(200, sent["device"]!!.jsonPrimitive.content.length)
        assertEquals(40, sent["nick"]!!.jsonPrimitive.content.length)
        assertTrue(sent["details"]!!.jsonPrimitive.content.length <= 200_000)
    }

    @Test
    fun tooManyAndNoNetworkAreSaidPlainly() = runTest {
        val limited = HttpClient(MockEngine { respond("""{"error":"5 reports an hour"}""", HttpStatusCode.TooManyRequests, json) })
        val tooMany = sendReport(limited, "https://api.example", report, null)
        assertTrue(tooMany is ReportResult.Failed && "Too many reports" in tooMany.why && "5 reports an hour" in tooMany.why, "$tooMany")

        val offline = HttpClient(MockEngine { throw kotlinx.io.IOException("no route") })
        val failed = sendReport(offline, "https://api.example", report, null)
        assertTrue(failed is ReportResult.Failed && "Couldn't reach" in failed.why, "$failed")

        val broken = HttpClient(MockEngine { respond("oops", HttpStatusCode.BadGateway) })
        val bad = sendReport(broken, "https://api.example", report, null)
        assertTrue(bad is ReportResult.Failed && "502" in bad.why, "$bad")
    }
}
