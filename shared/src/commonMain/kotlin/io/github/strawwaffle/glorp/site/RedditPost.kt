package io.github.strawwaffle.glorp.site

import io.github.strawwaffle.glorp.chat.ChatSocket
import io.github.strawwaffle.glorp.chat.chatJson
import io.ktor.client.HttpClient
import io.ktor.client.request.get
import io.ktor.client.request.header
import io.ktor.client.statement.bodyAsText
import io.ktor.http.HttpHeaders
import io.ktor.http.isSuccess
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

/** A Reddit post for its card under a message: where, what, who, its picture and the start of its text. */
data class RedditPost(val subreddit: String, val title: String, val author: String?, val picture: String?, val text: String)

private val REDDIT_POST = Regex("""^https?://(?:www\.|old\.|new\.|np\.|m\.)?reddit\.com/(?:r/\w{2,21}/)?comments/([a-z0-9]{1,12})(?:/|$|\?)""", RegexOption.IGNORE_CASE)

/** The post id in a Reddit post link, or null. */
fun redditPostId(link: String): String? = REDDIT_POST.find(link)?.groupValues?.get(1)?.lowercase()

/**
 * The post, from Reddit's JSON (one request), as the userscript asks it: its
 * own picture (i.redd.it), a gallery's first, or the link's preview; none for
 * NSFW or spoilers. Null when Reddit doesn't answer: it refuses anonymous
 * requests from some networks.
 */
suspend fun loadRedditPost(http: HttpClient, id: String): RedditPost? = runCatching {
    val response = http.get("https://www.reddit.com/comments/$id.json?raw_json=1&limit=1") { header(HttpHeaders.UserAgent, ChatSocket.USER_AGENT) }
    if (!response.status.isSuccess()) return null
    val d = (chatJson.parseToJsonElement(response.bodyAsText()) as JsonArray)[0].jsonObject["data"]!!.jsonObject["children"]!!
        .jsonArray[0].jsonObject["data"]!!.jsonObject
    fun s(key: String) = d[key]?.jsonPrimitive?.contentOrNull
    val hidden = d["over_18"]?.jsonPrimitive?.booleanOrNull == true || d["spoiler"]?.jsonPrimitive?.booleanOrNull == true
    val own = s("url")?.takeIf { Regex("""^https://i\.redd\.it/\S+\.(?:png|jpe?g|gif|webp)$""", RegexOption.IGNORE_CASE).matches(it) }
    val gallery = runCatching {
        val first = d["gallery_data"]!!.jsonObject["items"]!!.jsonArray[0].jsonObject["media_id"]!!.jsonPrimitive.content
        val source = d["media_metadata"]!!.jsonObject[first]!!.jsonObject["s"]!!.jsonObject
        (source["u"] ?: source["gif"])!!.jsonPrimitive.content
    }.getOrNull()
    val preview = runCatching {
        d["preview"]!!.jsonObject["images"]!!.jsonArray[0].jsonObject["source"]!!.jsonObject["url"]!!.jsonPrimitive.content
    }.getOrNull()
    val picture = if (hidden) null else (own ?: gallery ?: preview)?.takeIf { it.startsWith("https://") }
    RedditPost(
        subreddit = s("subreddit") ?: "",
        title = s("title") ?: return null,
        author = s("author"),
        picture = picture,
        text = (s("selftext") ?: "").trim().let { if (it.length > 600) it.take(600) + "…" else it },
    )
}.getOrNull()

