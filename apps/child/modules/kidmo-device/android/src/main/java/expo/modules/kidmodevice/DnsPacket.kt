package expo.modules.kidmodevice

import java.nio.ByteBuffer

/** Minimal IPv4/UDP/DNS parsing and building for the DNS-only VPN. */
object DnsPacket {

  class UdpQuery(
    val srcIp: ByteArray,
    val dstIp: ByteArray,
    val srcPort: Int,
    val dstPort: Int,
    val dns: ByteArray,
  )

  /** Returns the UDP payload if [packet] is an IPv4/UDP datagram to port 53, else null. */
  fun parseIpv4Udp(packet: ByteArray, length: Int): UdpQuery? {
    if (length < 28) return null
    val version = (packet[0].toInt() shr 4) and 0xF
    if (version != 4) return null
    val ihl = (packet[0].toInt() and 0xF) * 4
    if (packet[9].toInt() != 17 || length < ihl + 8) return null // not UDP
    val dstPort = u16(packet, ihl + 2)
    if (dstPort != 53) return null
    val udpLen = u16(packet, ihl + 4)
    val payloadLen = minOf(udpLen - 8, length - ihl - 8)
    if (payloadLen <= 12) return null
    return UdpQuery(
      srcIp = packet.copyOfRange(12, 16),
      dstIp = packet.copyOfRange(16, 20),
      srcPort = u16(packet, ihl),
      dstPort = dstPort,
      dns = packet.copyOfRange(ihl + 8, ihl + 8 + payloadLen),
    )
  }

  /** The first question's name (e.g. "www.example.com"), or null if malformed. */
  fun questionName(dns: ByteArray): String? {
    if (dns.size < 12 || u16(dns, 4) < 1) return null // QDCOUNT
    val labels = mutableListOf<String>()
    var i = 12
    while (i < dns.size) {
      val len = dns[i].toInt() and 0xFF
      if (len == 0) return labels.joinToString(".")
      if ((len and 0xC0) != 0 || i + 1 + len > dns.size) return null // compression not valid in a query
      labels.add(String(dns, i + 1, len, Charsets.US_ASCII))
      i += 1 + len
    }
    return null
  }

  /** End offset of the first question (name + QTYPE + QCLASS). */
  private fun questionEnd(dns: ByteArray): Int? {
    var i = 12
    while (i < dns.size) {
      val len = dns[i].toInt() and 0xFF
      if (len == 0) return (i + 1 + 4).takeIf { it <= dns.size }
      i += 1 + len
    }
    return null
  }

  /** NXDOMAIN answer for a blocked name: header + the original question, no records. */
  fun blockedResponse(query: ByteArray): ByteArray? {
    val end = questionEnd(query) ?: return null
    val out = query.copyOfRange(0, end)
    val rd = out[2].toInt() and 0x01
    out[2] = (0x80 or (query[2].toInt() and 0x78) or rd).toByte() // QR=1, keep opcode + RD
    out[3] = (0x80 or 0x03).toByte()                               // RA=1, RCODE=NXDOMAIN
    out[4] = 0; out[5] = 1                                         // QDCOUNT=1
    for (k in 6 until 12) out[k] = 0                               // AN/NS/AR = 0
    return out
  }

  /** Wraps a DNS response in IPv4/UDP, swapping addresses/ports of the original query. */
  fun buildResponse(q: UdpQuery, dns: ByteArray): ByteArray {
    val total = 20 + 8 + dns.size
    val out = ByteArray(total)
    ByteBuffer.wrap(out).apply {
      put(0x45.toByte())               // IPv4, IHL=5
      put(0)                           // TOS
      putShort(total.toShort())
      putShort(0)                      // identification
      putShort(0x4000.toShort())       // don't fragment
      put(64)                          // TTL
      put(17)                          // UDP
      putShort(0)                      // checksum (filled below)
      put(q.dstIp)                     // from the virtual DNS server
      put(q.srcIp)                     // back to the app
      putShort(q.dstPort.toShort())
      putShort(q.srcPort.toShort())
      putShort((8 + dns.size).toShort())
      putShort(0)                      // UDP checksum optional for IPv4
      put(dns)
    }
    val sum = ipChecksum(out, 0, 20)
    out[10] = (sum shr 8).toByte()
    out[11] = sum.toByte()
    return out
  }

  private fun ipChecksum(b: ByteArray, off: Int, len: Int): Int {
    var sum = 0L
    var i = off
    while (i < off + len) {
      sum += u16(b, i)
      i += 2
    }
    while ((sum shr 16) != 0L) sum = (sum and 0xFFFF) + (sum shr 16)
    return sum.inv().toInt() and 0xFFFF
  }

  private fun u16(b: ByteArray, i: Int) = ((b[i].toInt() and 0xFF) shl 8) or (b[i + 1].toInt() and 0xFF)
}
