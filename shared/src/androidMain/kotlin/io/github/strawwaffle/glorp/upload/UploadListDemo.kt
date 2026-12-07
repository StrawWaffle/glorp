package io.github.strawwaffle.glorp.upload

/**
 * Dev builds only (`--es upload-list-demo 1`): made-up rows in the recent
 * uploads, for screenshots, one per built-in host. Nothing is uploaded.
 * `--es upload-list-demo clear` empties the list again.
 */
fun fillUploadListDemo(context: android.content.Context, deleteLinks: io.github.strawwaffle.glorp.auth.SecretStore, how: String) {
    val now = System.currentTimeMillis()
    var at = now - 26 * 3_600_000L
    val list = RecentUploads(io.github.strawwaffle.glorp.chat.SharedChatPrefs(context), deleteLinks) { at }
    if (how == "clear") return list.clear()
    fun swatch(a: Int, b: Int): ByteArray? {
        val bitmap = android.graphics.Bitmap.createBitmap(320, 240, android.graphics.Bitmap.Config.ARGB_8888)
        android.graphics.Canvas(bitmap).drawPaint(android.graphics.Paint().apply {
            shader = android.graphics.LinearGradient(0f, 0f, 320f, 240f, a, b, android.graphics.Shader.TileMode.CLAMP)
        })
        val out = java.io.ByteArrayOutputStream()
        bitmap.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, out)
        return thumbnail(out.toByteArray())
    }
    fun host(id: String) = BUILT_IN_HOSTS.first { it.id == id }
    // Oldest first, so the newest ends up on top: catbox (anonymous, can't be deleted), i.nuuls.com,
    // put.icu (1 day, delete key) and img.fish (delete link). The secrets are made up and lead nowhere.
    list.add(host("catbox"), Uploaded("https://files.catbox.moe/demo01.png"), null, swatch(0xFF2E7D32.toInt(), 0xFFA5D6A7.toInt()))
    at = now - 50 * 60_000L
    list.add(host("nuuls"), Uploaded("https://i.nuuls.com/demo2.png"), null, swatch(0xFF6A1B9A.toInt(), 0xFFF48FB1.toInt()))
    at = now - 25 * 60_000L
    list.add(
        host("puticu"),
        Uploaded("https://put.icu/s/demo03.jpg", delete = DeleteSecret("demo-key", "https://put.icu/demo03.jpg")),
        24 * 3_600_000L,
        swatch(0xFFE65100.toInt(), 0xFFFFE082.toInt()),
    )
    at = now - 10 * 60_000L
    list.add(
        host("imgfish"),
        Uploaded("https://img.fish/demo04ab.png", delete = DeleteSecret("https://img.fish/destroy/" + "0".repeat(48))),
        null,
        swatch(0xFF01579B.toInt(), 0xFF80DEEA.toInt()),
    )
}
