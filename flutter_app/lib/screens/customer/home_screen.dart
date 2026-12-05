import 'package:flutter/material.dart';
import '../../core/api_client.dart';
import '../auth/login_screen.dart';
import 'vendor_detail_screen.dart';
import 'my_bookings_screen.dart';
import 'my_events_screen.dart';

class CustomerHomeScreen extends StatefulWidget {
  const CustomerHomeScreen({super.key});

  @override
  State<CustomerHomeScreen> createState() => _CustomerHomeScreenState();
}

class _CustomerHomeScreenState extends State<CustomerHomeScreen> {
  List<dynamic> categories = [];
  List<dynamic> vendors = [];
  int? selectedCategoryId;
  String selectedGov = 'إب';
  DateTime? selectedDate;
  final TextEditingController searchCtrl = TextEditingController();
  bool loading = true;

  final List<String> governorates = ['إب', 'صنعاء', 'تعز', 'عدن', 'الحديدة', 'ذمار', 'حضرموت'];

  @override
  void initState() {
    super.initState();
    _loadInitial();
  }

  Future<void> _loadInitial() async {
    setState(() => loading = true);
    try {
      final catRes = await ApiClient.get('/categories');
      categories = catRes['data'] ?? [];
      await _fetchVendors();
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
      }
    } finally {
      if (mounted) setState(() => loading = false);
    }
  }

  Future<void> _fetchVendors() async {
    setState(() => loading = true);
    try {
      final query = <String, String>{
        'governorate': selectedGov,
        if (selectedCategoryId != null) 'category_id': '$selectedCategoryId',
        if (searchCtrl.text.trim().isNotEmpty) 'q': searchCtrl.text.trim(),
        if (selectedDate != null) 'date': selectedDate!.toIso8601String().split('T').first,
      };
      final res = await ApiClient.get('/vendors', query: query);
      setState(() => vendors = res['data'] ?? []);
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
      }
    } finally {
      if (mounted) setState(() => loading = false);
    }
  }

  Future<void> _pickDate() async {
    final picked = await showDatePicker(
      context: context,
      initialDate: selectedDate ?? DateTime.now().add(const Duration(days: 3)),
      firstDate: DateTime.now(),
      lastDate: DateTime.now().add(const Duration(days: 365)),
    );
    if (picked != null) {
      setState(() => selectedDate = picked);
      _fetchVendors();
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('منصة خدمات الحفلات والمناسبات'),
        actions: [
          IconButton(
            tooltip: 'مناسباتي المجمّعة',
            icon: const Icon(Icons.event_note_rounded),
            onPressed: () => Navigator.push(
              context,
              MaterialPageRoute(builder: (_) => const MyEventsScreen()),
            ),
          ),
          IconButton(
            tooltip: 'حجوزاتي',
            icon: const Icon(Icons.receipt_long_rounded),
            onPressed: () => Navigator.push(
              context,
              MaterialPageRoute(builder: (_) => const MyBookingsScreen()),
            ),
          ),
          IconButton(
            tooltip: 'تسجيل الخروج',
            icon: const Icon(Icons.logout),
            onPressed: () async {
              await ApiClient.clearSession();
              if (!context.mounted) return;
              Navigator.pushReplacement(
                context,
                MaterialPageRoute(builder: (_) => const LoginScreen()),
              );
            },
          ),
        ],
      ),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.all(12),
            child: Column(
              children: [
                TextField(
                  controller: searchCtrl,
                  decoration: InputDecoration(
                    hintText: 'ابحث عن قاعة، مصور، طباخ، منشد، فرقة مزمار...',
                    prefixIcon: const Icon(Icons.search),
                    suffixIcon: IconButton(
                      icon: const Icon(Icons.arrow_circle_left_outlined),
                      onPressed: _fetchVendors,
                    ),
                    filled: true,
                    fillColor: Colors.white,
                    border: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(12),
                      borderSide: BorderSide.none,
                    ),
                  ),
                  onSubmitted: (_) => _fetchVendors(),
                ),
                const SizedBox(height: 8),
                Row(
                  children: [
                    Expanded(
                      child: DropdownButtonFormField<String>(
                        value: selectedGov,
                        decoration: InputDecoration(
                          filled: true,
                          fillColor: Colors.white,
                          contentPadding: const EdgeInsets.symmetric(horizontal: 12),
                          border: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(10),
                            borderSide: BorderSide.none,
                          ),
                        ),
                        items: governorates
                            .map((g) => DropdownMenuItem(value: g, child: Text('محافظة $g')))
                            .toList(),
                        onChanged: (val) {
                          if (val != null) {
                            setState(() => selectedGov = val);
                            _fetchVendors();
                          }
                        },
                      ),
                    ),
                    const SizedBox(width: 8),
                    OutlinedButton.icon(
                      onPressed: _pickDate,
                      icon: const Icon(Icons.calendar_month, size: 18),
                      label: Text(
                        selectedDate == null
                            ? 'تاريخ المناسبة'
                            : selectedDate!.toIso8601String().split('T').first,
                      ),
                    ),
                    if (selectedDate != null)
                      IconButton(
                        icon: const Icon(Icons.close, size: 18),
                        onPressed: () {
                          setState(() => selectedDate = null);
                          _fetchVendors();
                        },
                      ),
                  ],
                ),
              ],
            ),
          ),

          SizedBox(
            height: 44,
            child: ListView.builder(
              scrollDirection: Axis.horizontal,
              padding: const EdgeInsets.symmetric(horizontal: 12),
              itemCount: categories.length + 1,
              itemBuilder: (context, index) {
                if (index == 0) {
                  return Padding(
                    padding: const EdgeInsets.only(left: 6),
                    child: ChoiceChip(
                      label: const Text('الكل'),
                      selected: selectedCategoryId == null,
                      onSelected: (_) {
                        setState(() => selectedCategoryId = null);
                        _fetchVendors();
                      },
                    ),
                  );
                }
                final cat = categories[index - 1];
                final id = cat['id'] as int;
                return Padding(
                  padding: const EdgeInsets.only(left: 6),
                  child: ChoiceChip(
                    label: Text(cat['name_ar'] ?? ''),
                    selected: selectedCategoryId == id,
                    onSelected: (_) {
                      setState(() => selectedCategoryId = id);
                      _fetchVendors();
                    },
                  ),
                );
              },
            ),
          ),

          const SizedBox(height: 8),

          Expanded(
            child: loading
                ? const Center(child: CircularProgressIndicator())
                : vendors.isEmpty
                    ? const Center(child: Text('لا يوجد مقدمو خدمات مطابقون لخيارات البحث حالياً'))
                    : ListView.builder(
                        padding: const EdgeInsets.all(12),
                        itemCount: vendors.length,
                        itemBuilder: (context, index) {
                          final v = vendors[index];
                          final isQuote = v['booking_mode'] == 'quote_request';
                          return Card(
                            margin: const EdgeInsets.only(bottom: 10),
                            color: Colors.white,
                            child: ListTile(
                              contentPadding: const EdgeInsets.all(12),
                              title: Row(
                                children: [
                                  Expanded(
                                    child: Text(
                                      v['brand_name'] ?? '',
                                      style: const TextStyle(fontWeight: FontWeight.bold),
                                    ),
                                  ),
                                  if (v['is_verified'] == true)
                                    const Icon(Icons.verified, color: Colors.blue, size: 18),
                                ],
                              ),
                              subtitle: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  const SizedBox(height: 4),
                                  Text('${v['category_name']} • ${v['governorate']}${v['district'] != null ? ' - ${v['district']}' : ''}'),
                                  const SizedBox(height: 6),
                                  Row(
                                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                    children: [
                                      Text(
                                        isQuote
                                            ? 'التسعير: حسب الطلب (عرض سعر)'
                                            : 'يبدأ من: ${v['base_price'] ?? '—'} ر.ي',
                                        style: const TextStyle(
                                          color: Color(0xFF0F6B5B),
                                          fontWeight: FontWeight.w600,
                                        ),
                                      ),
                                      Row(
                                        children: [
                                          const Icon(Icons.star, color: Colors.amber, size: 16),
                                          Text(' ${v['rating_avg'] ?? '0.0'}'),
                                        ],
                                      ),
                                    ],
                                  ),
                                ],
                              ),
                              onTap: () => Navigator.push(
                                context,
                                MaterialPageRoute(
                                  builder: (_) => VendorDetailScreen(vendorId: v['id']),
                                ),
                              ),
                            ),
                          );
                        },
                      ),
          ),
        ],
      ),
    );
  }
}
