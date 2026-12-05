package io.github.strawwaffle.glorp.community

import io.github.strawwaffle.glorp.chat.ChatLine

private val nameWord = Regex("""\w{3,20}""")

/**
 * A logged line with the names in its text tappable, as chat marks them: a
 * word is a name when [known] has it (whoever wrote a line loaded beside it,
 * in lower case) or that person is in chat now ([inChat], lower case).
 */
internal fun ChatLine.withNames(known: Set<String>, inChat: (String) -> Boolean): ChatLine {
    if (kind != ChatLine.Kind.User) return this
    val names = nameWord.findAll(text).map { it.value }
        .filter { val k = it.lowercase(); k != nick?.lowercase() && (k in known || inChat(k)) }
        .distinct().toList()
    return if (names.isEmpty()) this else copy(mentioned = names)
}
