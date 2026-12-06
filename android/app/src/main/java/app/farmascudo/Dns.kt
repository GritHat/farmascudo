package app.farmascudo

import java.nio.ByteBuffer

/** Lettura e costruzione dei pacchetti IPv4/UDP/DNS che passano dall'interfaccia VPN. */
object Dns {
    class Query(val src: ByteArray, val dst: ByteArray, val srcPort: Int, val dstPort: Int, val payload: ByteArray)

    /** Restituisce la richiesta DNS contenuta nel pacchetto (solo IPv4 + UDP verso la porta 53). */
    fun parse(pkt: ByteArray, len: Int): Query? {
        if (len < 28 || (pkt[0].toInt() ushr 4) != 4 || pkt[9].toInt() != 17) return null
        val ihl = (pkt[0].toInt() and 0x0F) * 4
        if (len < ihl + 8) return null
        val dstPort = u16(pkt, ihl + 2)
        if (dstPort != 53) return null
        val udpLen = u16(pkt, ihl + 4)
        val payloadLen = minOf(udpLen - 8, len - ihl - 8)
        if (payloadLen < 12) return null
        return Query(pkt.copyOfRange(12, 16), pkt.copyOfRange(16, 20), u16(pkt, ihl), dstPort, pkt.copyOfRange(ihl + 8, ihl + 8 + payloadLen))
    }

    /** Nome richiesto (es. "www.esempio.it") e fine della sezione della domanda. */
    fun question(dns: ByteArray): Pair<String, Int>? {
        var i = 12; val sb = StringBuilder()
        while (i < dns.size) {
            val l = dns[i].toInt() and 0xFF
            if (l == 0) { i++; break }
            if (l and 0xC0 != 0 || i + 1 + l > dns.size) return null
            if (sb.isNotEmpty()) sb.append('.')
            sb.append(String(dns, i + 1, l, Charsets.US_ASCII)); i += 1 + l
        }
        if (i + 4 > dns.size) return null
        return sb.toString().lowercase() to (i + 4)
    }

    /** Risposta troncata dal server (bit TC): quella completa va chiesta via TCP. */
    fun truncated(dns: ByteArray) = dns.size >= 12 && (dns[2].toInt() and 0x02) != 0

    fun qtype(dns: ByteArray, qEnd: Int): Int = u16(dns, qEnd - 4)

    /** Risposta "il sito non esiste" (NXDOMAIN): il browser mostra un errore e non apre la pagina. */
    fun blocked(dns: ByteArray): ByteArray {
        val (_, end) = question(dns) ?: return dns
        val r = dns.copyOfRange(0, end)
        r[2] = (0x80 or (dns[2].toInt() and 0x79)).toByte() // QR=1, opcode e RD invariati
        r[3] = 0x83.toByte() // RA=1, RCODE=3
        r[6] = 0; r[7] = 0; r[8] = 0; r[9] = 0; r[10] = 0; r[11] = 0
        return r
    }

    /** Impacchetta la risposta DNS in IPv4/UDP, invertendo mittente e destinatario della richiesta. */
    fun wrap(q: Query, dns: ByteArray): ByteArray {
        val total = 20 + 8 + dns.size
        val b = ByteBuffer.allocate(total)
        b.put(0x45.toByte()); b.put(0); b.putShort(total.toShort()); b.putShort(0); b.putShort(0x4000.toShort())
        b.put(64); b.put(17); b.putShort(0); b.put(q.dst); b.put(q.src)
        b.putShort(q.dstPort.toShort()); b.putShort(q.srcPort.toShort()); b.putShort((8 + dns.size).toShort()); b.putShort(0)
        b.put(dns)
        val a = b.array()
        var sum = 0
        for (i in 0 until 20 step 2) sum += u16(a, i)
        while (sum ushr 16 != 0) sum = (sum and 0xFFFF) + (sum ushr 16)
        val cs = sum.inv() and 0xFFFF
        a[10] = (cs ushr 8).toByte(); a[11] = cs.toByte()
        return a
    }

    private fun u16(b: ByteArray, i: Int) = ((b[i].toInt() and 0xFF) shl 8) or (b[i + 1].toInt() and 0xFF)
}
