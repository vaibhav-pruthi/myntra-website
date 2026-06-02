import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  useWindowDimensions,
  TextInput,
  Platform,
  Linking,
} from "react-native";
import { useRouter } from "expo-router";
import {
  ArrowLeft,
  Calendar,
  Filter,
  RefreshCw,
  Download,
  Database,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Search,
  CreditCard,
  CheckCircle2,
  XCircle,
  AlertCircle,
  HelpCircle,
  TrendingUp,
} from "lucide-react-native";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import axios from "axios";
import { API_URL } from "@/utils/api";

export default function MyTransactions() {
  const router = useRouter();
  const { user } = useAuth();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const styles = getStyles(colors);

  const isLargeScreen = width >= 768;

  // Transaction state
  const [transactions, setTransactions] = useState<any[]>([]);
  const [totalRecords, setTotalRecords] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [currentPage, setCurrentPage] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [isExporting, setIsExporting] = useState(false);
  const [isSeeding, setIsSeeding] = useState(false);

  // Filter and Sorting state
  const [searchId, setSearchId] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [paymentModeFilter, setPaymentModeFilter] = useState("All");
  const [minAmount, setMinAmount] = useState("");
  const [maxAmount, setMaxAmount] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [limit, setLimit] = useState(10);
  const [sortBy, setSortBy] = useState("createdAt");
  const [sortOrder, setSortOrder] = useState("desc");

  const [showFilters, setShowFilters] = useState(true);

  // Fetch transactions list
  const fetchTransactions = async (pageToFetch = currentPage) => {
    if (!user) {
      setIsLoading(false);
      return;
    }
    try {
      setIsLoading(true);
      const params: any = {
        userId: user._id,
        page: pageToFetch,
        limit,
        sortBy,
        sortOrder,
      };

      if (searchId.trim()) params.transactionId = searchId.trim();
      if (statusFilter !== "All") params.status = statusFilter;
      if (paymentModeFilter !== "All") params.paymentMode = paymentModeFilter;
      if (minAmount) params.minAmount = Number(minAmount);
      if (maxAmount) params.maxAmount = Number(maxAmount);
      if (startDate) params.startDate = startDate;
      if (endDate) params.endDate = endDate;

      const response = await axios.get(`${API_URL}/transaction/history`, { params });
      setTransactions(response.data.transactions);
      setTotalPages(response.data.totalPages);
      setTotalRecords(response.data.totalRecords);
      setCurrentPage(response.data.currentPage);
    } catch (error) {
      console.error("Error fetching transactions:", error);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchTransactions(1);
  }, [user, limit, sortBy, sortOrder]);

  const handleApplyFilters = () => {
    fetchTransactions(1);
  };

  const handleResetFilters = () => {
    setSearchId("");
    setStatusFilter("All");
    setPaymentModeFilter("All");
    setMinAmount("");
    setMaxAmount("");
    setStartDate("");
    setEndDate("");
    // Trigger fetch directly
    setIsLoading(true);
    axios
      .get(`${API_URL}/transaction/history`, {
        params: {
          userId: user?._id,
          page: 1,
          limit,
          sortBy,
          sortOrder,
        },
      })
      .then((res) => {
        setTransactions(res.data.transactions);
        setTotalPages(res.data.totalPages);
        setTotalRecords(res.data.totalRecords);
        setCurrentPage(res.data.currentPage);
      })
      .catch((err) => console.error("Error resetting filters:", err))
      .finally(() => setIsLoading(false));
  };

  // Seed 10,000 testing records
  const handleSeedRecords = async () => {
    if (!user) return;
    try {
      setIsSeeding(true);
      const res = await axios.post(`${API_URL}/transaction/seed/${user._id}`);
      alert(res.data.message || "Successfully seeded records!");
      fetchTransactions(1);
    } catch (error) {
      console.error("Error seeding transactions:", error);
      alert("Failed to seed transaction records.");
    } finally {
      setIsSeeding(false);
    }
  };

  // CSV streaming exporter
  const handleExportCSV = async () => {
    if (!user) return;
    try {
      setIsExporting(true);
      const params: any = {
        userId: user._id,
        sortBy,
        sortOrder,
      };

      if (searchId.trim()) params.transactionId = searchId.trim();
      if (statusFilter !== "All") params.status = statusFilter;
      if (paymentModeFilter !== "All") params.paymentMode = paymentModeFilter;
      if (minAmount) params.minAmount = Number(minAmount);
      if (maxAmount) params.maxAmount = Number(maxAmount);
      if (startDate) params.startDate = startDate;
      if (endDate) params.endDate = endDate;

      // Construct URL query string
      const queryString = Object.keys(params)
        .map((key) => `${encodeURIComponent(key)}=${encodeURIComponent(params[key])}`)
        .join("&");

      const exportUrl = `${API_URL}/transaction/export?${queryString}`;

      if (Platform.OS === "web") {
        const link = document.createElement("a");
        link.href = exportUrl;
        link.setAttribute("download", `transactions_export_${Date.now()}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      } else {
        await Linking.openURL(exportUrl);
      }
    } catch (error) {
      console.error("Error exporting CSV:", error);
      alert("Failed to export transactions CSV.");
    } finally {
      setIsExporting(false);
    }
  };

  // PDF receipt generator
  const handleDownloadReceipt = async (transactionId: string) => {
    if (!user) return;
    try {
      const receiptUrl = `${API_URL}/transaction/receipt/${transactionId}?userId=${user._id}`;

      if (Platform.OS === "web") {
        window.open(receiptUrl, "_blank");
      } else {
        await Linking.openURL(receiptUrl);
      }
    } catch (error) {
      console.error("Error downloading receipt:", error);
      alert("Failed to download payment receipt PDF.");
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "Success":
        return <CheckCircle2 size={16} color={colors.success} />;
      case "Pending":
        return <AlertCircle size={16} color="#e6a23c" />;
      case "Failed":
        return <XCircle size={16} color="#f56c6c" />;
      case "Refunded":
        return <RefreshCw size={16} color="#909399" />;
      default:
        return <HelpCircle size={16} color={colors.textMuted} />;
    }
  };

  const getStatusStyle = (status: string) => {
    switch (status) {
      case "Success":
        return { bg: "rgba(0, 200, 83, 0.1)", text: colors.success };
      case "Pending":
        return { bg: "rgba(230, 162, 60, 0.1)", text: "#e6a23c" };
      case "Failed":
        return { bg: "rgba(245, 108, 108, 0.1)", text: "#f56c6c" };
      case "Refunded":
        return { bg: "rgba(144, 147, 153, 0.15)", text: "#7f828a" };
      default:
        return { bg: colors.border, text: colors.text };
    }
  };

  // Date range picker helpers
  const selectPresetRange = (days: number) => {
    const end = new Date();
    const start = new Date();
    start.setDate(start.getDate() - days);

    setStartDate(start.toISOString().slice(0, 10));
    setEndDate(end.toISOString().slice(0, 10));
  };

  if (!user) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
            <ArrowLeft size={24} color={colors.text} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Transactions</Text>
        </View>
        <View style={styles.emptyState}>
          <CreditCard size={64} color={colors.primary} style={{ marginBottom: 20 }} />
          <Text style={styles.emptyText}>Please login to view transactions</Text>
          <TouchableOpacity style={styles.loginBtn} onPress={() => router.push("/login")}>
            <Text style={styles.loginBtnText}>LOGIN</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  // Calculate quick summary metrics
  const successCount = transactions.filter((t) => t.status === "Success").length;
  const refundedCount = transactions.filter((t) => t.status === "Refunded").length;

  return (
    <View style={styles.container}>
      <View style={[styles.contentWrapper, isLargeScreen && styles.largeContentWrapper]}>
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
              <ArrowLeft size={24} color={colors.text} />
            </TouchableOpacity>
            <Text style={styles.headerTitle}>My Transactions</Text>
          </View>

          <View style={styles.headerActions}>
            <TouchableOpacity
              style={[styles.seedBtn, isSeeding && styles.disabledBtn]}
              onPress={handleSeedRecords}
              disabled={isSeeding}
            >
              {isSeeding ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <>
                  <Database size={15} color="#fff" />
                  <Text style={styles.seedBtnText}>Seed 10k Test Data</Text>
                </>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.exportBtn, isExporting && styles.disabledBtn]}
              onPress={handleExportCSV}
              disabled={isExporting}
            >
              {isExporting ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : (
                <>
                  <Download size={15} color={colors.primary} />
                  <Text style={styles.exportBtnText}>CSV Export</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </View>

        <ScrollView style={styles.scrollContainer} contentContainerStyle={{ paddingBottom: 40 }}>
          {/* Quick Metrics */}
          <View style={styles.metricsRow}>
            <View style={styles.metricCard}>
              <Text style={styles.metricLabel}>Total Transactions</Text>
              <Text style={styles.metricValue}>{totalRecords}</Text>
            </View>
            <View style={styles.metricCard}>
              <Text style={styles.metricLabel}>Filters Success Ratio</Text>
              <View style={styles.row}>
                <TrendingUp size={16} color={colors.success} style={{ marginRight: 4 }} />
                <Text style={[styles.metricValue, { color: colors.success }]}>
                  {transactions.length > 0
                    ? `${Math.round((successCount / transactions.length) * 100)}%`
                    : "100%"}
                </Text>
              </View>
            </View>
            <View style={styles.metricCard}>
              <Text style={styles.metricLabel}>Refunds (Page)</Text>
              <Text style={[styles.metricValue, { color: "#7f828a" }]}>{refundedCount}</Text>
            </View>
          </View>

          {/* Collapsible Filter Section */}
          <View style={styles.filterSection}>
            <TouchableOpacity
              style={styles.filterHeader}
              onPress={() => setShowFilters(!showFilters)}
            >
              <View style={styles.row}>
                <Filter size={18} color={colors.primary} style={{ marginRight: 8 }} />
                <Text style={styles.filterTitle}>Advanced Filter Panel</Text>
              </View>
              <Text style={styles.toggleText}>{showFilters ? "Collapse" : "Expand"}</Text>
            </TouchableOpacity>

            {showFilters && (
              <View style={styles.filterBody}>
                {/* Search query */}
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>Search Transaction / Invoice ID</Text>
                  <View style={styles.searchBox}>
                    <Search size={16} color={colors.textMuted} style={{ marginRight: 8 }} />
                    <TextInput
                      style={styles.textInput}
                      placeholder="Enter exact Transaction ID or partial Invoice ID..."
                      placeholderTextColor={colors.textMuted}
                      value={searchId}
                      onChangeText={setSearchId}
                    />
                  </View>
                </View>

                {/* Amount range */}
                <View style={styles.rowGrid}>
                  <View style={[styles.inputGroup, { flex: 1, marginRight: 10 }]}>
                    <Text style={styles.label}>Min Amount (INR)</Text>
                    <TextInput
                      style={styles.textInput}
                      placeholder="Min"
                      placeholderTextColor={colors.textMuted}
                      keyboardType="numeric"
                      value={minAmount}
                      onChangeText={setMinAmount}
                    />
                  </View>
                  <View style={[styles.inputGroup, { flex: 1 }]}>
                    <Text style={styles.label}>Max Amount (INR)</Text>
                    <TextInput
                      style={styles.textInput}
                      placeholder="Max"
                      placeholderTextColor={colors.textMuted}
                      keyboardType="numeric"
                      value={maxAmount}
                      onChangeText={setMaxAmount}
                    />
                  </View>
                </View>

                {/* Date range inputs */}
                <View style={styles.rowGrid}>
                  <View style={[styles.inputGroup, { flex: 1, marginRight: 10 }]}>
                    <Text style={styles.label}>Start Date</Text>
                    <View style={styles.searchBox}>
                      <Calendar size={15} color={colors.textMuted} style={{ marginRight: 6 }} />
                      <TextInput
                        style={styles.textInput}
                        placeholder="YYYY-MM-DD"
                        placeholderTextColor={colors.textMuted}
                        value={startDate}
                        onChangeText={setStartDate}
                      />
                    </View>
                  </View>
                  <View style={[styles.inputGroup, { flex: 1 }]}>
                    <Text style={styles.label}>End Date</Text>
                    <View style={styles.searchBox}>
                      <Calendar size={15} color={colors.textMuted} style={{ marginRight: 6 }} />
                      <TextInput
                        style={styles.textInput}
                        placeholder="YYYY-MM-DD"
                        placeholderTextColor={colors.textMuted}
                        value={endDate}
                        onChangeText={setEndDate}
                      />
                    </View>
                  </View>
                </View>

                {/* Date range presets */}
                <View style={styles.presetsRow}>
                  <TouchableOpacity
                    style={styles.presetBadge}
                    onPress={() => selectPresetRange(30)}
                  >
                    <Text style={styles.presetBadgeText}>Last 30 Days</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.presetBadge}
                    onPress={() => selectPresetRange(180)}
                  >
                    <Text style={styles.presetBadgeText}>Last 6 Months</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.presetBadge}
                    onPress={() => {
                      setStartDate("");
                      setEndDate("");
                    }}
                  >
                    <Text style={styles.presetBadgeText}>Clear Date</Text>
                  </TouchableOpacity>
                </View>

                {/* Dropdown status filters */}
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>Payment Status</Text>
                  <View style={styles.selectorRow}>
                    {["All", "Success", "Pending", "Failed", "Refunded"].map((st) => (
                      <TouchableOpacity
                        key={st}
                        style={[
                          styles.selectorButton,
                          statusFilter === st && styles.selectorButtonActive,
                        ]}
                        onPress={() => setStatusFilter(st)}
                      >
                        <Text
                          style={[
                            styles.selectorText,
                            statusFilter === st && styles.selectorTextActive,
                          ]}
                        >
                          {st}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>

                {/* Dropdown payment modes */}
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>Payment Method</Text>
                  <View style={styles.selectorRow}>
                    {["All", "Card", "UPI", "NetBanking", "COD", "Wallet"].map((pm) => (
                      <TouchableOpacity
                        key={pm}
                        style={[
                          styles.selectorButton,
                          paymentModeFilter === pm && styles.selectorButtonActive,
                        ]}
                        onPress={() => setPaymentModeFilter(pm)}
                      >
                        <Text
                          style={[
                            styles.selectorText,
                            paymentModeFilter === pm && styles.selectorTextActive,
                          ]}
                        >
                          {pm}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>

                {/* Sort Column & Order */}
                <View style={styles.rowGrid}>
                  <View style={[styles.inputGroup, { flex: 2, marginRight: 10 }]}>
                    <Text style={styles.label}>Sort Column</Text>
                    <View style={styles.selectorRow}>
                      {[
                        { key: "createdAt", label: "Date" },
                        { key: "amount", label: "Amount" },
                        { key: "status", label: "Status" },
                        { key: "invoiceId", label: "Invoice ID" },
                      ].map((item) => (
                        <TouchableOpacity
                          key={item.key}
                          style={[
                            styles.selectorButton,
                            styles.smallButton,
                            sortBy === item.key && styles.selectorButtonActive,
                          ]}
                          onPress={() => setSortBy(item.key)}
                        >
                          <Text
                            style={[
                              styles.selectorText,
                              sortBy === item.key && styles.selectorTextActive,
                            ]}
                          >
                            {item.label}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>

                  <View style={[styles.inputGroup, { flex: 1 }]}>
                    <Text style={styles.label}>Sort Order</Text>
                    <View style={styles.selectorRow}>
                      {[
                        { key: "desc", label: "NEW" },
                        { key: "asc", label: "OLD" },
                      ].map((item) => (
                        <TouchableOpacity
                          key={item.key}
                          style={[
                            styles.selectorButton,
                            styles.smallButton,
                            sortOrder === item.key && styles.selectorButtonActive,
                          ]}
                          onPress={() => setSortOrder(item.key)}
                        >
                          <Text
                            style={[
                              styles.selectorText,
                              sortOrder === item.key && styles.selectorTextActive,
                            ]}
                          >
                            {item.label}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                </View>

                {/* Buttons block */}
                <View style={styles.buttonActions}>
                  <TouchableOpacity style={styles.resetBtn} onPress={handleResetFilters}>
                    <Text style={styles.resetBtnText}>Reset Filters</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.applyBtn} onPress={handleApplyFilters}>
                    <Text style={styles.applyBtnText}>Apply Search & Filters</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </View>

          {/* Transactions List View */}
          {isLoading ? (
            <View style={styles.centerLoader}>
              <ActivityIndicator size="large" color={colors.primary} />
              <Text style={{ marginTop: 10, color: colors.textMuted }}>Querying records...</Text>
            </View>
          ) : transactions.length === 0 ? (
            <View style={styles.emptyState}>
              <CreditCard size={48} color={colors.textMuted} style={{ marginBottom: 15 }} />
              <Text style={styles.emptyText}>No matching transaction records found</Text>
              <Text style={styles.emptySubtext}>
                Try adjusting your search criteria, dates, status filters, or seed mock records to test.
              </Text>
            </View>
          ) : isLargeScreen ? (
            /* Responsive Desktop Table Grid */
            <View style={styles.tableContainer}>
              <View style={styles.tableHeader}>
                <Text style={[styles.th, { flex: 1.5 }]}>Invoice ID</Text>
                <Text style={[styles.th, { flex: 1.5 }]}>Transaction ID</Text>
                <Text style={[styles.th, { flex: 1.2 }]}>Date & Time</Text>
                <Text style={[styles.th, { flex: 1 }]}>Method</Text>
                <Text style={[styles.th, { flex: 1, textAlign: "right" }]}>Amount</Text>
                <Text style={[styles.th, { flex: 1, textAlign: "center" }]}>Status</Text>
                <Text style={[styles.th, { flex: 1.2, textAlign: "center" }]}>Receipt</Text>
              </View>

              {transactions.map((t) => {
                const dateVal = new Date(t.createdAt).toLocaleString();
                const statusStyles = getStatusStyle(t.status);
                return (
                  <View key={t._id} style={styles.tableRow}>
                    <Text style={[styles.td, { flex: 1.5, fontWeight: "bold" }]}>
                      {t.invoiceId}
                    </Text>
                    <Text style={[styles.td, { flex: 1.5, fontSize: 11 }]} numberOfLines={1}>
                      {t._id}
                    </Text>
                    <Text style={[styles.td, { flex: 1.2, fontSize: 12 }]}>{dateVal}</Text>
                    <Text style={[styles.td, { flex: 1 }]}>{t.paymentMode}</Text>
                    <Text style={[styles.td, { flex: 1, textAlign: "right", fontWeight: "bold" }]}>
                      ₹{t.amount.toLocaleString()}
                    </Text>
                    <View style={{ flex: 1, alignItems: "center" }}>
                      <View style={[styles.statusBadge, { backgroundColor: statusStyles.bg }]}>
                        {getStatusIcon(t.status)}
                        <Text style={[styles.statusText, { color: statusStyles.text }]}>
                          {t.status}
                        </Text>
                      </View>
                    </View>
                    <View style={{ flex: 1.2, alignItems: "center" }}>
                      <TouchableOpacity
                        style={styles.downloadIconBtn}
                        onPress={() => handleDownloadReceipt(t._id)}
                      >
                        <Download size={14} color={colors.primary} />
                        <Text style={styles.downloadIconTxt}>PDF</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })}
            </View>
          ) : (
            /* Responsive Mobile Cards Stack */
            <View style={styles.cardContainer}>
              {transactions.map((t) => {
                const dateVal = new Date(t.createdAt).toLocaleString();
                const statusStyles = getStatusStyle(t.status);
                return (
                  <View key={t._id} style={styles.transactionCard}>
                    <View style={styles.cardHeaderRow}>
                      <View>
                        <Text style={styles.cardInvoice}>{t.invoiceId}</Text>
                        <Text style={styles.cardId}>ID: {t._id}</Text>
                      </View>
                      <View style={[styles.statusBadge, { backgroundColor: statusStyles.bg }]}>
                        {getStatusIcon(t.status)}
                        <Text style={[styles.statusText, { color: statusStyles.text }]}>
                          {t.status}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.cardDetails}>
                      <View style={styles.cardDetailCol}>
                        <Text style={styles.detailLabelText}>Payment Mode</Text>
                        <Text style={styles.detailValText}>{t.paymentMode}</Text>
                      </View>
                      <View style={styles.cardDetailCol}>
                        <Text style={styles.detailLabelText}>Date & Time</Text>
                        <Text style={styles.detailValText}>{dateVal}</Text>
                      </View>
                    </View>

                    <View style={styles.cardFooterRow}>
                      <View style={styles.cardAmountContainer}>
                        <Text style={styles.amountLabel}>Total Amount</Text>
                        <Text style={styles.amountValue}>₹{t.amount.toLocaleString()}</Text>
                      </View>

                      <TouchableOpacity
                        style={styles.receiptDownloadBtn}
                        onPress={() => handleDownloadReceipt(t._id)}
                      >
                        <Download size={16} color={colors.primary} style={{ marginRight: 6 }} />
                        <Text style={styles.receiptDownloadBtnText}>Receipt PDF</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })}
            </View>
          )}

          {/* Pagination Component */}
          {transactions.length > 0 && (
            <View style={styles.paginationSection}>
              {/* Limit selector */}
              <View style={styles.limitSelector}>
                <Text style={styles.limitText}>Rows per page:</Text>
                {[10, 25, 50, 100].map((pageSize) => (
                  <TouchableOpacity
                    key={pageSize}
                    style={[
                      styles.pageSizeBtn,
                      limit === pageSize && styles.pageSizeBtnActive,
                    ]}
                    onPress={() => {
                      setLimit(pageSize);
                      setCurrentPage(1);
                    }}
                  >
                    <Text
                      style={[
                        styles.pageSizeText,
                        limit === pageSize && styles.pageSizeTextActive,
                      ]}
                    >
                      {pageSize}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* Navigation controls */}
              <View style={styles.pageNavigator}>
                <TouchableOpacity
                  style={[styles.navArrow, currentPage === 1 && styles.disabledNavArrow]}
                  disabled={currentPage === 1}
                  onPress={() => fetchTransactions(1)}
                >
                  <ChevronsLeft size={18} color={currentPage === 1 ? colors.textMuted : colors.text} />
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.navArrow, currentPage === 1 && styles.disabledNavArrow]}
                  disabled={currentPage === 1}
                  onPress={() => fetchTransactions(currentPage - 1)}
                >
                  <ChevronLeft size={18} color={currentPage === 1 ? colors.textMuted : colors.text} />
                </TouchableOpacity>

                <Text style={styles.pageInfoText}>
                  Page {currentPage} of {totalPages}
                </Text>

                <TouchableOpacity
                  style={[styles.navArrow, currentPage === totalPages && styles.disabledNavArrow]}
                  disabled={currentPage === totalPages}
                  onPress={() => fetchTransactions(currentPage + 1)}
                >
                  <ChevronRight
                    size={18}
                    color={currentPage === totalPages ? colors.textMuted : colors.text}
                  />
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.navArrow, currentPage === totalPages && styles.disabledNavArrow]}
                  disabled={currentPage === totalPages}
                  onPress={() => fetchTransactions(totalPages)}
                >
                  <ChevronsRight
                    size={18}
                    color={currentPage === totalPages ? colors.textMuted : colors.text}
                  />
                </TouchableOpacity>
              </View>

              <Text style={styles.recordCounterText}>
                Showing {(currentPage - 1) * limit + 1} -{" "}
                {Math.min(currentPage * limit, totalRecords)} of {totalRecords} records
              </Text>
            </View>
          )}
        </ScrollView>
      </View>
    </View>
  );
}

const getStyles = (colors: any) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    contentWrapper: {
      flex: 1,
      width: "100%",
      alignSelf: "center",
      maxWidth: 800,
    },
    largeContentWrapper: {
      maxWidth: 1000,
    },
    header: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      padding: 15,
      paddingTop: 50,
      backgroundColor: colors.surface,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      flexWrap: "wrap",
      gap: 10,
    },
    headerLeft: {
      flexDirection: "row",
      alignItems: "center",
    },
    backBtn: {
      marginRight: 15,
      padding: 4,
    },
    headerTitle: {
      fontSize: 20,
      fontWeight: "bold",
      color: colors.text,
    },
    headerActions: {
      flexDirection: "row",
      gap: 8,
    },
    seedBtn: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: colors.primary,
      paddingVertical: 8,
      paddingHorizontal: 12,
      borderRadius: 6,
      gap: 6,
    },
    seedBtnText: {
      color: "#fff",
      fontSize: 12,
      fontWeight: "bold",
    },
    exportBtn: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.primary,
      paddingVertical: 8,
      paddingHorizontal: 12,
      borderRadius: 6,
      gap: 6,
    },
    exportBtnText: {
      color: colors.primary,
      fontSize: 12,
      fontWeight: "bold",
    },
    disabledBtn: {
      opacity: 0.6,
    },
    scrollContainer: {
      flex: 1,
      padding: 15,
    },
    metricsRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      gap: 10,
      marginBottom: 20,
    },
    metricCard: {
      flex: 1,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 8,
      padding: 12,
      shadowColor: colors.cardShadow,
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.05,
      shadowRadius: 2,
      elevation: 2,
    },
    metricLabel: {
      fontSize: 11,
      color: colors.textMuted,
      marginBottom: 4,
    },
    metricValue: {
      fontSize: 18,
      fontWeight: "bold",
      color: colors.text,
    },
    filterSection: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      marginBottom: 20,
      overflow: "hidden",
      shadowColor: colors.cardShadow,
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.05,
      shadowRadius: 2,
      elevation: 2,
    },
    filterHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      padding: 15,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      backgroundColor: colors.inputBg,
    },
    filterTitle: {
      fontSize: 14,
      fontWeight: "bold",
      color: colors.text,
    },
    toggleText: {
      fontSize: 12,
      color: colors.primary,
      fontWeight: "bold",
    },
    filterBody: {
      padding: 15,
      gap: 15,
    },
    inputGroup: {
      gap: 6,
    },
    label: {
      fontSize: 12,
      color: colors.textMuted,
      fontWeight: "600",
    },
    searchBox: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: colors.inputBg,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 6,
      paddingHorizontal: 10,
      height: 40,
    },
    textInput: {
      flex: 1,
      color: colors.text,
      fontSize: 14,
      paddingVertical: 8,
    },
    rowGrid: {
      flexDirection: "row",
    },
    presetsRow: {
      flexDirection: "row",
      gap: 8,
    },
    presetBadge: {
      backgroundColor: colors.inputBg,
      borderWidth: 1,
      borderColor: colors.border,
      paddingVertical: 5,
      paddingHorizontal: 10,
      borderRadius: 15,
    },
    presetBadgeText: {
      fontSize: 11,
      color: colors.text,
    },
    selectorRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
    },
    selectorButton: {
      backgroundColor: colors.inputBg,
      borderWidth: 1,
      borderColor: colors.border,
      paddingVertical: 8,
      paddingHorizontal: 12,
      borderRadius: 6,
      alignItems: "center",
    },
    selectorButtonActive: {
      borderColor: colors.primary,
      backgroundColor: colors.accent,
    },
    smallButton: {
      paddingVertical: 6,
      paddingHorizontal: 10,
      borderRadius: 4,
    },
    selectorText: {
      fontSize: 12,
      color: colors.text,
    },
    selectorTextActive: {
      color: colors.primary,
      fontWeight: "bold",
    },
    buttonActions: {
      flexDirection: "row",
      justifyContent: "flex-end",
      gap: 10,
      marginTop: 5,
    },
    resetBtn: {
      backgroundColor: colors.inputBg,
      borderWidth: 1,
      borderColor: colors.border,
      paddingVertical: 10,
      paddingHorizontal: 16,
      borderRadius: 6,
    },
    resetBtnText: {
      color: colors.text,
      fontSize: 13,
      fontWeight: "bold",
    },
    applyBtn: {
      backgroundColor: colors.primary,
      paddingVertical: 10,
      paddingHorizontal: 20,
      borderRadius: 6,
    },
    applyBtnText: {
      color: "#fff",
      fontSize: 13,
      fontWeight: "bold",
    },
    centerLoader: {
      padding: 50,
      justifyContent: "center",
      alignItems: "center",
    },
    emptyState: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      padding: 30,
      alignItems: "center",
      textAlign: "center",
    },
    emptyText: {
      fontSize: 16,
      fontWeight: "bold",
      color: colors.text,
      marginBottom: 6,
    },
    emptySubtext: {
      fontSize: 13,
      color: colors.textMuted,
      textAlign: "center",
      lineHeight: 18,
      maxWidth: 400,
    },
    loginBtn: {
      backgroundColor: colors.primary,
      paddingVertical: 12,
      paddingHorizontal: 40,
      borderRadius: 8,
      marginTop: 20,
    },
    loginBtnText: {
      color: "#fff",
      fontWeight: "bold",
      fontSize: 16,
    },
    /* Table Grid styling for desktop */
    tableContainer: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      overflow: "hidden",
      shadowColor: colors.cardShadow,
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.05,
      shadowRadius: 2,
      elevation: 2,
    },
    tableHeader: {
      flexDirection: "row",
      backgroundColor: colors.inputBg,
      paddingVertical: 12,
      paddingHorizontal: 15,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    th: {
      fontSize: 12,
      fontWeight: "bold",
      color: colors.textMuted,
    },
    tableRow: {
      flexDirection: "row",
      alignItems: "center",
      paddingVertical: 12,
      paddingHorizontal: 15,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    td: {
      fontSize: 13,
      color: colors.text,
    },
    statusBadge: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      paddingVertical: 4,
      paddingHorizontal: 8,
      borderRadius: 12,
    },
    statusText: {
      fontSize: 11,
      fontWeight: "bold",
    },
    downloadIconBtn: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: colors.accent,
      borderWidth: 1,
      borderColor: colors.primary,
      borderRadius: 4,
      paddingVertical: 4,
      paddingHorizontal: 8,
      gap: 4,
    },
    downloadIconTxt: {
      fontSize: 10,
      fontWeight: "bold",
      color: colors.primary,
    },
    /* Mobile Cards Stack styling */
    cardContainer: {
      gap: 15,
    },
    transactionCard: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      padding: 15,
      shadowColor: colors.cardShadow,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.05,
      shadowRadius: 3,
      elevation: 2,
    },
    cardHeaderRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "flex-start",
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      paddingBottom: 10,
      marginBottom: 10,
    },
    cardInvoice: {
      fontSize: 15,
      fontWeight: "bold",
      color: colors.text,
    },
    cardId: {
      fontSize: 11,
      color: colors.textMuted,
      marginTop: 2,
    },
    cardDetails: {
      flexDirection: "row",
      justifyContent: "space-between",
      marginBottom: 15,
    },
    cardDetailCol: {
      flex: 1,
    },
    detailLabelText: {
      fontSize: 11,
      color: colors.textMuted,
      marginBottom: 4,
    },
    detailValText: {
      fontSize: 13,
      color: colors.text,
      fontWeight: "500",
    },
    cardFooterRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      borderTopWidth: 1,
      borderTopColor: colors.border,
      paddingTop: 10,
    },
    cardAmountContainer: {
      flex: 1,
    },
    amountLabel: {
      fontSize: 11,
      color: colors.textMuted,
      marginBottom: 2,
    },
    amountValue: {
      fontSize: 16,
      fontWeight: "bold",
      color: colors.text,
    },
    receiptDownloadBtn: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: colors.accent,
      borderWidth: 1,
      borderColor: colors.primary,
      paddingVertical: 6,
      paddingHorizontal: 12,
      borderRadius: 6,
    },
    receiptDownloadBtnText: {
      fontSize: 12,
      fontWeight: "bold",
      color: colors.primary,
    },
    /* Pagination component */
    paginationSection: {
      marginTop: 25,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      padding: 15,
      alignItems: "center",
      gap: 12,
    },
    limitSelector: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
    },
    limitText: {
      fontSize: 12,
      color: colors.textMuted,
      marginRight: 4,
    },
    pageSizeBtn: {
      backgroundColor: colors.inputBg,
      borderWidth: 1,
      borderColor: colors.border,
      paddingVertical: 4,
      paddingHorizontal: 8,
      borderRadius: 4,
    },
    pageSizeBtnActive: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    pageSizeText: {
      fontSize: 11,
      color: colors.text,
    },
    pageSizeTextActive: {
      color: "#fff",
      fontWeight: "bold",
    },
    pageNavigator: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
    },
    navArrow: {
      backgroundColor: colors.inputBg,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 6,
      padding: 6,
      justifyContent: "center",
      alignItems: "center",
    },
    disabledNavArrow: {
      opacity: 0.4,
    },
    pageInfoText: {
      fontSize: 13,
      fontWeight: "bold",
      color: colors.text,
    },
    recordCounterText: {
      fontSize: 11,
      color: colors.textMuted,
    },
    row: {
      flexDirection: "row",
      alignItems: "center",
    },
  });
