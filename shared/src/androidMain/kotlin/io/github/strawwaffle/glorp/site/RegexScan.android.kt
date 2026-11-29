package io.github.strawwaffle.glorp.site

internal actual fun Regex.groupsOfAll(input: CharSequence): List<List<String>> {
    val matcher = toPattern().matcher(input)
    val out = ArrayList<List<String>>()
    while (matcher.find()) out += List(matcher.groupCount() + 1) { matcher.group(it).orEmpty() }
    return out
}
