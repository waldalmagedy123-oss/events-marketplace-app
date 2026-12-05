import 'package:flutter/material.dart';
import '../../core/api_client.dart';

class BookingChatScreen extends StatefulWidget {
  final int bookingId;
  final String title;

  const BookingChatScreen({
    super.key,
    required this.bookingId,
    required this.title,
  });

  @override
  State<BookingChatScreen> createState() => _BookingChatScreenState();
}

class _BookingChatScreenState extends State<BookingChatScreen> {
  List<dynamic> messages = [];
  int? currentUserId;
  bool loading = true;
  bool sending = false;
  final TextEditingController msgCtrl = TextEditingController();
  final TextEditingController attachCtrl = TextEditingController();

  @override
  void initState() {
    super.initState();
    _initChat();
  }

  Future<void> _initChat() async {
    final user = await ApiClient.getSavedUser();
    currentUserId = user?['id'] is int ? user!['id'] : int.tryParse('${user?['id']}');
    await _loadMessages();
  }

  Future<void> _loadMessages() async {
    setState(() => loading = true);
    try {
      final res = await ApiClient.get('/bookings/${widget.bookingId}/messages');
      setState(() => messages = res['data'] ?? []);
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(e.toString().replaceFirst('Exception: ', ''))),
        );
      }
    } finally {
      if (mounted) setState(() => loading = false);
    }
  }

  Future<void> _sendMessage() async {
    final text = msgCtrl.text.trim();
    final attach = attachCtrl.text.trim();
    if (text.isEmpty && attach.isEmpty) return;

    setState(() => sending = true);
    try {
      await ApiClient.post('/bookings/${widget.bookingId}/messages', {
        'body': text,
        if (attach.isNotEmpty) 'attachment_url': attach,
      });
      msgCtrl.clear();
      attachCtrl.clear();
      await _loadMessages();
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(e.toString().replaceFirst('Exception: ', ''))),
        );
      }
    } finally {
      if (mounted) setState(() => sending = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: Text(widget.title),
        actions: [
          IconButton(
            tooltip: 'تحديث الرسائل',
            icon: const Icon(Icons.refresh),
            onPressed: _loadMessages,
          ),
        ],
      ),
      body: Column(
        children: [
          Expanded(
            child: loading
                ? const Center(child: CircularProgressIndicator())
                : messages.isEmpty
                    ? const Center(child: Text('لا توجد رسائل بعد، ابدأ بتنسيق تفاصيل الطلب'))
                    : ListView.builder(
                        padding: const EdgeInsets.all(12),
                        itemCount: messages.length,
                        itemBuilder: (context, index) {
                          final m = messages[index];
                          final isMine = '${m['sender_id']}' == '$currentUserId';
                          return Align(
                            alignment: isMine ? Alignment.centerLeft : Alignment.centerRight,
                            child: Container(
                              margin: const EdgeInsets.only(bottom: 8),
                              padding: const EdgeInsets.all(12),
                              constraints: BoxConstraints(
                                maxWidth: MediaQuery.of(context).size.width * 0.78,
                              ),
                              decoration: BoxDecoration(
                                color: isMine ? const Color(0xFF0F6B5B) : Colors.white,
                                borderRadius: BorderRadius.circular(12),
                              ),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    m['sender_name'] ?? '',
                                    style: TextStyle(
                                      fontSize: 12,
                                      fontWeight: FontWeight.bold,
                                      color: isMine ? Colors.white70 : Colors.grey[700],
                                    ),
                                  ),
                                  if (m['body'] != null && '${m['body']}'.isNotEmpty) ...[
                                    const SizedBox(height: 4),
                                    Text(
                                      '${m['body']}',
                                      style: TextStyle(
                                        color: isMine ? Colors.white : Colors.black87,
                                      ),
                                    ),
                                  ],
                                  if (m['attachment_url'] != null &&
                                      '${m['attachment_url']}'.isNotEmpty) ...[
                                    const SizedBox(height: 6),
                                    Text(
                                      'مرفق: ${m['attachment_url']}',
                                      style: TextStyle(
                                        fontSize: 12,
                                        decoration: TextDecoration.underline,
                                        color: isMine ? Colors.amberAccent : Colors.blue[800],
                                      ),
                                    ),
                                  ],
                                ],
                              ),
                            ),
                          );
                        },
                      ),
          ),
          Container(
            padding: const EdgeInsets.all(10),
            color: Colors.white,
            child: Column(
              children: [
                TextField(
                  controller: attachCtrl,
                  decoration: const InputDecoration(
                    isDense: true,
                    hintText: 'رابط مرفق أو موقع أو ملف (اختياري)',
                    border: OutlineInputBorder(),
                  ),
                ),
                const SizedBox(height: 8),
                Row(
                  children: [
                    Expanded(
                      child: TextField(
                        controller: msgCtrl,
                        decoration: const InputDecoration(
                          hintText: 'اكتب رسالتك هنا...',
                          border: OutlineInputBorder(),
                        ),
                        onSubmitted: (_) => _sendMessage(),
                      ),
                    ),
                    const SizedBox(width: 8),
                    IconButton.filled(
                      onPressed: sending ? null : _sendMessage,
                      icon: sending
                          ? const SizedBox(
                              width: 18,
                              height: 18,
                              child: CircularProgressIndicator(color: Colors.white, strokeWidth: 2),
                            )
                          : const Icon(Icons.send),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
