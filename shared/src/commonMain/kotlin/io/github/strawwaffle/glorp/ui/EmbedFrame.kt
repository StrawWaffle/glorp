package io.github.strawwaffle.glorp.ui

/**
 * The page a web player loads, with the site's bigscreen as its address: the
 * embed in a full-size iframe, as bigscreen has it (YouTube and Twitch check
 * where they're embedded).
 */
internal fun embedFrame(url: String): String {
    val src = url.replace("&", "&amp;").replace("\"", "&quot;")
    return """<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">
<style>html,body{margin:0;background:#000;overflow:hidden}iframe{position:fixed;left:0;top:0;border:0}</style>
</head><body><iframe src="$src" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowfullscreen></iframe>
<script>(function(){var f=document.querySelector('iframe');function fit(){f.style.width=innerWidth+'px';f.style.height=innerHeight+'px'}fit();addEventListener('resize',fit)})()</script>
</body></html>"""
}
