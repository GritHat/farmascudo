package app.farmascudo

import org.junit.Assert.*
import org.junit.Test
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.InetAddress

class DnsTest {
    // Richiesta DNS reale per "www.kamagra-it.com" tipo A, con record EDNS aggiuntivo
    private fun query(name: String): ByteArray {
        val out = java.io.ByteArrayOutputStream()
        out.write(byteArrayOf(0x12, 0x34, 0x01, 0x00, 0, 1, 0, 0, 0, 0, 0, 1))
        name.split('.').forEach { out.write(it.length); out.write(it.toByteArray()) }
        out.write(byteArrayOf(0, 0, 1, 0, 1))
        out.write(byteArrayOf(0, 0, 41, 0x10, 0, 0, 0, 0, 0, 0, 0)) // OPT
        return out.toByteArray()
    }
    private fun ipUdp(dns: ByteArray): ByteArray {
        val total = 28 + dns.size
        val p = ByteArray(total)
        p[0] = 0x45; p[2] = (total shr 8).toByte(); p[3] = total.toByte(); p[8] = 64; p[9] = 17
        byteArrayOf(10, 111, 222.toByte(), 1).copyInto(p, 12); byteArrayOf(10, 111, 222.toByte(), 2).copyInto(p, 16)
        p[20] = (40000 shr 8).toByte(); p[21] = 40000.toByte(); p[22] = 0; p[23] = 53
        p[24] = ((8 + dns.size) shr 8).toByte(); p[25] = (8 + dns.size).toByte()
        dns.copyInto(p, 28)
        return p
    }

    @Test fun parseQuestion() {
        val pkt = ipUdp(query("www.Kamagra-IT.com"))
        val q = Dns.parse(pkt, pkt.size)!!
        assertEquals(40000, q.srcPort)
        val (name, end) = Dns.question(q.payload)!!
        assertEquals("www.kamagra-it.com", name)
        assertEquals(1, Dns.qtype(q.payload, end))
    }

    @Test fun ignoresNonDns() {
        val pkt = ipUdp(query("a.it")); pkt[23] = 80
        assertNull(Dns.parse(pkt, pkt.size))
    }

    @Test fun blockedIsNxdomainWithSameId() {
        val dns = query("kamagra-it.com")
        val r = Dns.blocked(dns)
        assertEquals(0x12, r[0].toInt()); assertEquals(0x34, r[1].toInt())
        assertEquals(0x81, r[2].toInt() and 0xFF)        // risposta, ricorsione richiesta
        assertEquals(3, r[3].toInt() and 0x0F)            // NXDOMAIN
        assertEquals(0, r[11].toInt())                     // niente record aggiuntivi
        assertEquals(Dns.question(dns)!!.second, r.size)
    }

    @Test fun wrapSwapsAddressesAndChecksum() {
        val pkt = ipUdp(query("x.it")); val q = Dns.parse(pkt, pkt.size)!!
        val out = Dns.wrap(q, byteArrayOf(1, 2, 3))
        assertArrayEquals(byteArrayOf(10, 111, 222.toByte(), 2), out.copyOfRange(12, 16))
        assertArrayEquals(byteArrayOf(10, 111, 222.toByte(), 1), out.copyOfRange(16, 20))
        assertEquals(53, ((out[20].toInt() and 0xFF) shl 8) or (out[21].toInt() and 0xFF))
        assertEquals(40000, ((out[22].toInt() and 0xFF) shl 8) or (out[23].toInt() and 0xFF))
        var sum = 0; for (i in 0 until 20 step 2) sum += ((out[i].toInt() and 0xFF) shl 8) or (out[i + 1].toInt() and 0xFF)
        while (sum ushr 16 != 0) sum = (sum and 0xFFFF) + (sum ushr 16)
        assertEquals(0xFFFF, sum) // checksum IPv4 valido
    }

    @Test fun forwardedAnswerFromRealResolverParses() {
        // Inoltro reale a un resolver pubblico (come fa la VPN per i siti consentiti)
        val dns = query("www.efarma.com")
        val ans = try {
            DatagramSocket().use { s -> s.soTimeout = 4000; s.send(DatagramPacket(dns, dns.size, InetAddress.getByName("1.1.1.1"), 53))
                val b = ByteArray(4096); val p = DatagramPacket(b, b.size); s.receive(p); b.copyOf(p.length) }
        } catch (e: Exception) { return } // senza rete il test viene saltato
        assertEquals(0x12, ans[0].toInt()); assertEquals(0, ans[3].toInt() and 0x0F)
        assertTrue(((ans[6].toInt() and 0xFF) shl 8 or (ans[7].toInt() and 0xFF)) > 0) // almeno una risposta
    }

    @Test fun truncatedFlag() {
        val r = query("a.it"); r[2] = (0x80 or 0x02).toByte()
        assertTrue(Dns.truncated(r))
        r[2] = 0x80.toByte(); assertFalse(Dns.truncated(r))
        assertFalse(Dns.truncated(ByteArray(5)))
        // la risposta "bloccato" non è mai troncata, anche se la richiesta aveva il bit TC
        val q = query("a.it"); q[2] = 0x03; assertFalse(Dns.truncated(Dns.blocked(q)))
    }
}
