import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  TextInput,
  Modal,
  Platform,
  Alert,
} from "react-native";
import { useRouter } from "expo-router";
import { MapPin, Plus, Trash2, Edit2, Check, ChevronLeft, X } from "lucide-react-native";
import React, { useEffect, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import * as SecureStore from "expo-secure-store";

interface Address {
  id: string;
  name: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  isDefault: boolean;
}

const STORAGE_KEY = "user_addresses";

export default function Addresses() {
  const router = useRouter();
  const { user } = useAuth();
  const { colors } = useTheme();
  const styles = getStyles(colors);

  const [addresses, setAddresses] = useState<Address[]>([]);
  const [isModalVisible, setIsModalVisible] = useState(false);
  const [editingAddress, setEditingAddress] = useState<Address | null>(null);

  // Form states
  const [name, setName] = useState("");
  const [addressLine1, setAddressLine1] = useState("");
  const [addressLine2, setAddressLine2] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [country, setCountry] = useState("");
  const [isDefault, setIsDefault] = useState(false);

  useEffect(() => {
    loadAddresses();
  }, [user]);

  const loadAddresses = async () => {
    try {
      const isWeb = Platform.OS === "web";
      let data = "";
      if (isWeb) {
        data = localStorage.getItem(STORAGE_KEY) || "";
      } else {
        data = (await SecureStore.getItemAsync(STORAGE_KEY)) || "";
      }

      if (data) {
        setAddresses(JSON.parse(data));
      } else {
        // Pre-populate with default address
        const defaultAddr: Address[] = [
          {
            id: "addr_default_1",
            name: user?.name || "John Doe",
            addressLine1: "123 Main Street",
            addressLine2: "Apt 4B",
            city: "New York",
            state: "NY",
            postalCode: "10001",
            country: "United States",
            isDefault: true,
          },
        ];
        setAddresses(defaultAddr);
        saveAddresses(defaultAddr);
      }
    } catch (err) {
      console.log("Error loading addresses:", err);
    }
  };

  const saveAddresses = async (newAddresses: Address[]) => {
    try {
      const isWeb = Platform.OS === "web";
      const stringified = JSON.stringify(newAddresses);
      if (isWeb) {
        localStorage.setItem(STORAGE_KEY, stringified);
      } else {
        await SecureStore.setItemAsync(STORAGE_KEY, stringified);
      }
    } catch (err) {
      console.log("Error saving addresses:", err);
    }
  };

  const openAddModal = () => {
    setEditingAddress(null);
    setName("");
    setAddressLine1("");
    setAddressLine2("");
    setCity("");
    setState("");
    setPostalCode("");
    setCountry("United States");
    setIsDefault(addresses.length === 0);
    setIsModalVisible(true);
  };

  const openEditModal = (addr: Address) => {
    setEditingAddress(addr);
    setName(addr.name);
    setAddressLine1(addr.addressLine1);
    setAddressLine2(addr.addressLine2);
    setCity(addr.city);
    setState(addr.state);
    setPostalCode(addr.postalCode);
    setCountry(addr.country);
    setIsDefault(addr.isDefault);
    setIsModalVisible(true);
  };

  const handleSave = () => {
    if (!name || !addressLine1 || !city || !state || !postalCode || !country) {
      alert("Please fill in all required fields.");
      return;
    }

    let updatedAddresses = [...addresses];

    if (editingAddress) {
      // Edit mode
      updatedAddresses = updatedAddresses.map((addr) => {
        if (addr.id === editingAddress.id) {
          return {
            ...addr,
            name,
            addressLine1,
            addressLine2,
            city,
            state,
            postalCode,
            country,
            isDefault: isDefault || addr.isDefault, // remain default if it already was
          };
        }
        return addr;
      });
    } else {
      // Add mode
      const newAddress: Address = {
        id: "addr_" + Date.now(),
        name,
        addressLine1,
        addressLine2,
        city,
        state,
        postalCode,
        country,
        isDefault: isDefault || addresses.length === 0,
      };
      updatedAddresses.push(newAddress);
    }

    // If this address is set to default, unset isDefault on others
    if (isDefault) {
      const activeId = editingAddress ? editingAddress.id : updatedAddresses[updatedAddresses.length - 1].id;
      updatedAddresses = updatedAddresses.map((addr) => ({
        ...addr,
        isDefault: addr.id === activeId,
      }));
    }

    setAddresses(updatedAddresses);
    saveAddresses(updatedAddresses);
    setIsModalVisible(false);
  };

  const handleDelete = (id: string) => {
    const addressToDelete = addresses.find((addr) => addr.id === id);
    if (addressToDelete?.isDefault && addresses.length > 1) {
      alert("Please set another address as default before deleting this one.");
      return;
    }

    const performDelete = () => {
      const updated = addresses.filter((addr) => addr.id !== id);
      // If we deleted the only address, no default is needed. If we deleted and others remain, ensure one is default
      if (updated.length > 0 && !updated.some((a) => a.isDefault)) {
        updated[0].isDefault = true;
      }
      setAddresses(updated);
      saveAddresses(updated);
    };

    if (Platform.OS === "web") {
      if (confirm("Are you sure you want to delete this address?")) {
        performDelete();
      }
    } else {
      Alert.alert(
        "Delete Address",
        "Are you sure you want to delete this shipping address?",
        [
          { text: "Cancel", style: "cancel" },
          { text: "Delete", style: "destructive", onPress: performDelete },
        ]
      );
    }
  };

  const handleSetDefault = (id: string) => {
    const updated = addresses.map((addr) => ({
      ...addr,
      isDefault: addr.id === id,
    }));
    setAddresses(updated);
    saveAddresses(updated);
  };

  if (!user) {
    return (
      <View style={styles.container}>
        <View style={styles.emptyState}>
          <Text style={styles.emptyText}>Please login to view addresses.</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
          <ChevronLeft size={24} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>My Addresses</Text>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <Text style={styles.sectionSubtitle}>Manage your shipping and delivery destinations.</Text>

        {addresses.map((addr) => (
          <View key={addr.id} style={[styles.addressCard, addr.isDefault && styles.addressCardDefault]}>
            <View style={styles.cardHeader}>
              <Text style={styles.recipientName}>{addr.name}</Text>
              {addr.isDefault && (
                <View style={styles.defaultBadge}>
                  <Text style={styles.defaultBadgeText}>DEFAULT</Text>
                </View>
              )}
            </View>

            <Text style={styles.addressLine}>{addr.addressLine1}</Text>
            {addr.addressLine2 ? <Text style={styles.addressLine}>{addr.addressLine2}</Text> : null}
            <Text style={styles.addressLine}>
              {addr.city}, {addr.state} - {addr.postalCode}
            </Text>
            <Text style={styles.addressLine}>{addr.country}</Text>

            <View style={styles.cardFooter}>
              {!addr.isDefault ? (
                <TouchableOpacity
                  style={styles.setDefaultButton}
                  onPress={() => handleSetDefault(addr.id)}
                >
                  <Text style={styles.setDefaultText}>Set as Default</Text>
                </TouchableOpacity>
              ) : (
                <View style={{ flex: 1 }} />
              )}

              <View style={styles.actionRow}>
                <TouchableOpacity style={styles.actionButton} onPress={() => openEditModal(addr)}>
                  <Edit2 size={16} color={colors.textMuted} />
                  <Text style={styles.actionText}>Edit</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.actionButton} onPress={() => handleDelete(addr.id)}>
                  <Trash2 size={16} color={colors.primary} />
                  <Text style={[styles.actionText, { color: colors.primary }]}>Delete</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        ))}

        <TouchableOpacity style={styles.addButton} onPress={openAddModal}>
          <Plus size={20} color="#fff" />
          <Text style={styles.addButtonText}>ADD NEW ADDRESS</Text>
        </TouchableOpacity>
      </ScrollView>

      {/* Add/Edit Modal */}
      <Modal animationType="slide" transparent={true} visible={isModalVisible} onRequestClose={() => setIsModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{editingAddress ? "Edit Address" : "Add Address"}</Text>
              <TouchableOpacity onPress={() => setIsModalVisible(false)} style={styles.closeBtn}>
                <X size={24} color={colors.text} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalForm} showsVerticalScrollIndicator={false}>
              <Text style={styles.inputLabel}>Name *</Text>
              <TextInput style={styles.input} placeholder="Recipient Name" placeholderTextColor={colors.textMuted} value={name} onChangeText={setName} />

              <Text style={styles.inputLabel}>Address Line 1 *</Text>
              <TextInput style={styles.input} placeholder="Street address, P.O. box, company name" placeholderTextColor={colors.textMuted} value={addressLine1} onChangeText={setAddressLine1} />

              <Text style={styles.inputLabel}>Address Line 2</Text>
              <TextInput style={styles.input} placeholder="Apartment, suite, unit, building, floor, etc." placeholderTextColor={colors.textMuted} value={addressLine2} onChangeText={setAddressLine2} />

              <View style={styles.formRow}>
                <View style={styles.formCol}>
                  <Text style={styles.inputLabel}>City *</Text>
                  <TextInput style={styles.input} placeholder="City" placeholderTextColor={colors.textMuted} value={city} onChangeText={setCity} />
                </View>
                <View style={styles.formCol}>
                  <Text style={styles.inputLabel}>State *</Text>
                  <TextInput style={styles.input} placeholder="State" placeholderTextColor={colors.textMuted} value={state} onChangeText={setState} />
                </View>
              </View>

              <View style={styles.formRow}>
                <View style={styles.formCol}>
                  <Text style={styles.inputLabel}>Pin Code *</Text>
                  <TextInput style={styles.input} placeholder="ZIP / postal code" placeholderTextColor={colors.textMuted} keyboardType="numeric" value={postalCode} onChangeText={setPostalCode} />
                </View>
                <View style={styles.formCol}>
                  <Text style={styles.inputLabel}>Country *</Text>
                  <TextInput style={styles.input} placeholder="Country" placeholderTextColor={colors.textMuted} value={country} onChangeText={setCountry} />
                </View>
              </View>

              <TouchableOpacity style={styles.checkboxRow} activeOpacity={0.8} onPress={() => setIsDefault(!isDefault)}>
                <View style={[styles.checkbox, isDefault && styles.checkboxChecked]}>
                  {isDefault ? <Check size={14} color="#fff" /> : null}
                </View>
                <Text style={styles.checkboxLabel}>Make this my default shipping address</Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.saveButton} onPress={handleSave}>
                <Text style={styles.saveButtonText}>SAVE ADDRESS</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const getStyles = (colors: any) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    header: {
      flexDirection: "row",
      alignItems: "center",
      padding: 15,
      paddingTop: 50,
      backgroundColor: colors.surface,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    backButton: {
      padding: 5,
      marginRight: 10,
    },
    headerTitle: {
      fontSize: 20,
      fontWeight: "bold",
      color: colors.text,
    },
    scrollContent: {
      padding: 15,
      paddingBottom: 40,
    },
    sectionSubtitle: {
      fontSize: 14,
      color: colors.textMuted,
      marginBottom: 20,
    },
    addressCard: {
      backgroundColor: colors.surface,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 15,
      marginBottom: 15,
      shadowColor: colors.cardShadow,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.05,
      shadowRadius: 4,
      elevation: 2,
    },
    addressCardDefault: {
      borderColor: colors.primary,
      borderWidth: 1.5,
    },
    cardHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 10,
    },
    recipientName: {
      fontSize: 16,
      fontWeight: "bold",
      color: colors.text,
    },
    defaultBadge: {
      backgroundColor: colors.primary,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 4,
    },
    defaultBadgeText: {
      color: "#fff",
      fontSize: 10,
      fontWeight: "bold",
    },
    addressLine: {
      fontSize: 14,
      color: colors.text,
      marginBottom: 4,
      lineHeight: 20,
    },
    cardFooter: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginTop: 15,
      paddingTop: 12,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    setDefaultButton: {
      paddingVertical: 5,
    },
    setDefaultText: {
      fontSize: 13,
      color: colors.primary,
      fontWeight: "bold",
    },
    actionRow: {
      flexDirection: "row",
      gap: 15,
    },
    actionButton: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
    },
    actionText: {
      fontSize: 13,
      color: colors.textMuted,
      fontWeight: "500",
    },
    addButton: {
      flexDirection: "row",
      backgroundColor: colors.primary,
      borderRadius: 10,
      padding: 15,
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      marginTop: 10,
      shadowColor: colors.primary,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.15,
      shadowRadius: 5,
      elevation: 4,
    },
    addButtonText: {
      color: "#fff",
      fontWeight: "bold",
      fontSize: 15,
    },
    emptyState: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      padding: 20,
    },
    emptyText: {
      color: colors.textMuted,
      fontSize: 16,
    },
    modalOverlay: {
      flex: 1,
      backgroundColor: "rgba(0,0,0,0.6)",
      justifyContent: "flex-end",
      alignItems: "center",
    },
    modalContent: {
      width: "100%",
      maxWidth: 600,
      height: "85%",
      backgroundColor: colors.surface,
      borderTopLeftRadius: 20,
      borderTopRightRadius: 20,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 20,
    },
    modalHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 20,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      paddingBottom: 10,
    },
    modalTitle: {
      fontSize: 18,
      fontWeight: "bold",
      color: colors.text,
    },
    closeBtn: {
      padding: 5,
    },
    modalForm: {
      flex: 1,
    },
    inputLabel: {
      fontSize: 13,
      fontWeight: "bold",
      color: colors.textMuted,
      marginBottom: 5,
      marginTop: 10,
    },
    input: {
      backgroundColor: colors.inputBg,
      color: colors.text,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 8,
      paddingHorizontal: 12,
      paddingVertical: 10,
      fontSize: 14,
      marginBottom: 10,
    },
    formRow: {
      flexDirection: "row",
      justifyContent: "space-between",
    },
    formCol: {
      width: "48%",
    },
    checkboxRow: {
      flexDirection: "row",
      alignItems: "center",
      marginVertical: 15,
      gap: 10,
    },
    checkbox: {
      width: 20,
      height: 20,
      borderRadius: 4,
      borderWidth: 1.5,
      borderColor: colors.primary,
      justifyContent: "center",
      alignItems: "center",
    },
    checkboxChecked: {
      backgroundColor: colors.primary,
    },
    checkboxLabel: {
      fontSize: 14,
      color: colors.text,
    },
    saveButton: {
      backgroundColor: colors.primary,
      borderRadius: 10,
      padding: 15,
      alignItems: "center",
      justifyContent: "center",
      marginTop: 20,
      marginBottom: 40,
    },
    saveButtonText: {
      color: "#fff",
      fontWeight: "bold",
      fontSize: 15,
    },
  });
