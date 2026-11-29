package io.github.strawwaffle.glorp.site

internal actual fun Regex.groupsOfAll(input: CharSequence): List<List<String>> =
    findAll(input).map { it.groupValues }.toList()
