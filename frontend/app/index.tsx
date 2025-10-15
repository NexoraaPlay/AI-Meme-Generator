import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Dimensions,
  Platform,
  KeyboardAvoidingView,
  Keyboard,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaView } from 'react-native-safe-area-context';
import Constants from 'expo-constants';

const { width, height } = Dimensions.get('window');
const BACKEND_URL = process.env.EXPO_PUBLIC_BACKEND_URL || 'http://localhost:8001';

interface Category {
  id: string;
  name: string;
  emoji: string;
}

interface Story {
  id: string;
  title: string;
  content: string;
  image_base64: string;
  category: string;
  created_at: string;
}

const COLORS = {
  primary: '#6366F1',
  secondary: '#8B5CF6',
  background: '#0F172A',
  cardBg: '#1E293B',
  text: '#F1F5F9',
  textSecondary: '#94A3B8',
  accent: '#F59E0B',
  success: '#10B981',
  error: '#EF4444',
};

export default function App() {
  const [deviceId, setDeviceId] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'home' | 'create' | 'gallery' | 'premium'>('home');
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [prompt, setPrompt] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [generatedStory, setGeneratedStory] = useState<any>(null);
  const [storyImage, setStoryImage] = useState<string>('');
  const [myStories, setMyStories] = useState<Story[]>([]);
  const [selectedStory, setSelectedStory] = useState<Story | null>(null);
  const [userStats, setUserStats] = useState<any>(null);
  const [loadingImage, setLoadingImage] = useState<boolean>(false);

  useEffect(() => {
    initializeApp();
  }, []);

  useEffect(() => {
    if (activeTab === 'gallery' && deviceId) {
      loadMyStories();
    }
    if (deviceId) {
      loadUserStats();
    }
  }, [activeTab, deviceId]);

  const initializeApp = async () => {
    try {
      let id = await AsyncStorage.getItem('device_id');
      if (!id) {
        id = `device_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        await AsyncStorage.setItem('device_id', id);
      }
      setDeviceId(id);
      await loadCategories();
    } catch (error) {
      console.error('Initialization error:', error);
    }
  };

  const loadCategories = async () => {
    try {
      const response = await fetch(`${BACKEND_URL}/api/categories`);
      const data = await response.json();
      console.log('Categories loaded:', data.categories);
      setCategories(data.categories);
    } catch (error) {
      console.error('Error loading categories:', error);
      // Fallback kategoriler
      const fallbackCategories = [
        { id: 'adventure', name: 'Macera', emoji: '🗺️' },
        { id: 'romance', name: 'Romantik', emoji: '💕' },
        { id: 'scifi', name: 'Bilim Kurgu', emoji: '🚀' },
        { id: 'horror', name: 'Korku', emoji: '👻' },
        { id: 'fantasy', name: 'Fantastik', emoji: '🧙' },
        { id: 'mystery', name: 'Gizem', emoji: '🔍' },
      ];
      console.log('Using fallback categories:', fallbackCategories);
      setCategories(fallbackCategories);
    }
  };

  const loadUserStats = async () => {
    try {
      const response = await fetch(`${BACKEND_URL}/api/user/stats/${deviceId}`);
      const data = await response.json();
      setUserStats(data);
    } catch (error) {
      console.error('Error loading user stats:', error);
    }
  };

  const handleGenerateStory = async () => {
    console.log('🔍 DEBUG: handleGenerateStory called');
    console.log('🔍 DEBUG: selectedCategory:', selectedCategory);
    console.log('🔍 DEBUG: prompt:', prompt);
    console.log('🔍 DEBUG: deviceId:', deviceId);
    console.log('🔍 DEBUG: BACKEND_URL:', BACKEND_URL);
    
    if (!selectedCategory || !prompt.trim()) {
      console.log('🔍 DEBUG: Validation failed - showing alert');
      Alert.alert('Uyarı', 'Lütfen kategori seçin ve bir konu girin');
      return;
    }

    console.log('🔍 DEBUG: Validation passed - starting story generation');
    Keyboard.dismiss();
    setLoading(true);
    setGeneratedStory(null);
    setStoryImage('');

    try {
      console.log('🔍 DEBUG: Making API call to:', `${BACKEND_URL}/api/stories/generate`);
      const response = await fetch(`${BACKEND_URL}/api/stories/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: selectedCategory,
          prompt: prompt.trim(),
          device_id: deviceId,
        }),
      });

      console.log('🔍 DEBUG: API response status:', response.status);
      const data = await response.json();
      console.log('🔍 DEBUG: API response data:', data);

      if (!response.ok) {
        throw new Error(data.detail || 'Hikaye oluşturulamadı');
      }

      setGeneratedStory(data);
      await loadUserStats();
      
      // Generate image automatically
      await handleGenerateImage(data.story);
    } catch (error: any) {
      console.log('🔍 DEBUG: Error occurred:', error.message);
      Alert.alert('Hata', error.message || 'Hikaye oluşturulurken bir hata oluştu');
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateImage = async (storyText: string) => {
    setLoadingImage(true);
    try {
      const response = await fetch(`${BACKEND_URL}/api/stories/generate-image`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          story_text: storyText,
          device_id: deviceId,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || 'Görsel oluşturulamadı');
      }

      setStoryImage(data.image_base64);
    } catch (error: any) {
      Alert.alert('Uyarı', 'Görsel oluşturulamadı, ancak hikaye hazır!');
    } finally {
      setLoadingImage(false);
    }
  };

  const handleSaveStory = async () => {
    if (!generatedStory || !storyImage) {
      Alert.alert('Uyarı', 'Hikaye ve görsel oluşturulmalı');
      return;
    }

    try {
      const response = await fetch(`${BACKEND_URL}/api/stories/save`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          device_id: deviceId,
          title: generatedStory.title,
          content: generatedStory.story,
          image_base64: storyImage,
          category: selectedCategory,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || 'Kaydedilemedi');
      }

      Alert.alert('Başarılı!', 'Hikaye galerinize kaydedildi!', [
        {
          text: 'Galeriye Git',
          onPress: () => {
            setActiveTab('gallery');
            setGeneratedStory(null);
            setStoryImage('');
            setPrompt('');
            setSelectedCategory('');
          },
        },
        { text: 'Tamam' },
      ]);
    } catch (error: any) {
      Alert.alert('Hata', error.message || 'Kaydedilirken bir hata oluştu');
    }
  };

  const loadMyStories = async () => {
    try {
      const response = await fetch(`${BACKEND_URL}/api/stories/list/${deviceId}`);
      const data = await response.json();
      setMyStories(data.stories || []);
    } catch (error) {
      console.error('Error loading stories:', error);
    }
  };

  const handleDeleteStory = async (storyId: string) => {
    Alert.alert('Sil', 'Bu hikayeyi silmek istediğinize emin misiniz?', [
      { text: 'İptal', style: 'cancel' },
      {
        text: 'Sil',
        style: 'destructive',
        onPress: async () => {
          try {
            await fetch(`${BACKEND_URL}/api/stories/${storyId}`, {
              method: 'DELETE',
            });
            await loadMyStories();
            setSelectedStory(null);
          } catch (error) {
            Alert.alert('Hata', 'Silinemedi');
          }
        },
      },
    ]);
  };

  const renderHome = () => (
    <ScrollView style={styles.container} contentContainerStyle={styles.scrollContent}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>AI Story Creator</Text>
        <Text style={styles.headerSubtitle}>Hayal gücünüzü serbest bırakın</Text>
      </View>

      {userStats && (
        <View style={styles.statsCard}>
          <Text style={styles.statsText}>
            {userStats.is_premium ? '✨ Premium Üye' : `🎯 Kalan Hikaye: ${userStats.remaining_stories}`}
          </Text>
        </View>
      )}

      <TouchableOpacity
        style={styles.createButton}
        onPress={() => setActiveTab('create')}
      >
        <Text style={styles.createButtonText}>✍️ Yeni Hikaye Oluştur</Text>
      </TouchableOpacity>

      <Text style={styles.sectionTitle}>Kategoriler</Text>
      <View style={styles.categoryGrid}>
        {categories.map((cat) => (
          <TouchableOpacity
            key={cat.id}
            style={styles.categoryCard}
            onPress={() => {
              setSelectedCategory(cat.id);
              setActiveTab('create');
            }}
          >
            <Text style={styles.categoryEmoji}>{cat.emoji}</Text>
            <Text style={styles.categoryName}>{cat.name}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </ScrollView>
  );

  const renderCreate = () => (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={styles.flex}
    >
      <ScrollView style={styles.container} contentContainerStyle={styles.scrollContent}>
        <Text style={styles.sectionTitle}>Hikaye Oluştur</Text>

        <Text style={styles.label}>Kategori Seçin</Text>
        <View style={styles.categoryRow}>
          {categories.map((cat) => (
            <TouchableOpacity
              key={cat.id}
              style={[
                styles.categoryChip,
                selectedCategory === cat.id ? styles.categoryChipSelected : null,
              ]}
              onPress={() => setSelectedCategory(cat.id)}
            >
              <Text style={styles.categoryChipEmoji}>{cat.emoji}</Text>
              <Text
                style={[
                  styles.categoryChipText,
                  selectedCategory === cat.id ? styles.categoryChipTextSelected : null,
                ]}
              >
                {cat.name}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={styles.label}>Hikaye Konusu</Text>
        <TextInput
          style={styles.input}
          placeholder="Örn: Uzayda kaybolmuş bir astronot..."
          placeholderTextColor={COLORS.textSecondary}
          value={prompt}
          onChangeText={setPrompt}
          multiline
          numberOfLines={4}
        />

        <TouchableOpacity
          style={[styles.generateButton, loading && styles.buttonDisabled]}
          onPress={handleGenerateStory}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.generateButtonText}>🪄 Hikaye Oluştur</Text>
          )}
        </TouchableOpacity>

        {generatedStory && (
          <View style={styles.resultCard}>
            <Text style={styles.storyTitle}>{generatedStory.title}</Text>
            <Text style={styles.storyContent}>{generatedStory.story}</Text>

            {loadingImage && (
              <View style={styles.imageLoading}>
                <ActivityIndicator size="large" color={COLORS.primary} />
                <Text style={styles.imageLoadingText}>Görsel oluşturuluyor...</Text>
              </View>
            )}

            {storyImage && (
              <Image
                source={{ uri: storyImage }}
                style={styles.storyImage}
                resizeMode="cover"
              />
            )}

            {storyImage && (
              <TouchableOpacity style={styles.saveButton} onPress={handleSaveStory}>
                <Text style={styles.saveButtonText}>💾 Galeriye Kaydet</Text>
              </TouchableOpacity>
            )}
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );

  const renderGallery = () => (
    <ScrollView style={styles.container} contentContainerStyle={styles.scrollContent}>
      <Text style={styles.sectionTitle}>Hikaye Galerim</Text>

      {myStories.length === 0 ? (
        <View style={styles.emptyState}>
          <Text style={styles.emptyStateText}>Henüz hikaye yok</Text>
          <Text style={styles.emptyStateSubtext}>Hemen bir hikaye oluşturun!</Text>
        </View>
      ) : (
        <View style={styles.galleryGrid}>
          {myStories.map((story) => (
            <TouchableOpacity
              key={story.id}
              style={styles.galleryCard}
              onPress={() => setSelectedStory(story)}
            >
              {story.image_base64 && (
                <Image
                  source={{ uri: story.image_base64 }}
                  style={styles.galleryImage}
                  resizeMode="cover"
                />
              )}
              <View style={styles.galleryCardContent}>
                <Text style={styles.galleryCardTitle} numberOfLines={2}>
                  {story.title}
                </Text>
                <Text style={styles.galleryCardDate}>
                  {new Date(story.created_at).toLocaleDateString('tr-TR')}
                </Text>
              </View>
            </TouchableOpacity>
          ))}
        </View>
      )}

      <Modal visible={!!selectedStory} animationType="slide" onRequestClose={() => setSelectedStory(null)}>
        <SafeAreaView style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <TouchableOpacity onPress={() => setSelectedStory(null)}>
              <Text style={styles.modalCloseText}>✕ Kapat</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => selectedStory && handleDeleteStory(selectedStory.id)}>
              <Text style={styles.modalDeleteText}>🗑️ Sil</Text>
            </TouchableOpacity>
          </View>
          <ScrollView contentContainerStyle={styles.modalContent}>
            {selectedStory && (
              <>
                <Text style={styles.modalTitle}>{selectedStory.title}</Text>
                {selectedStory.image_base64 && (
                  <Image
                    source={{ uri: selectedStory.image_base64 }}
                    style={styles.modalImage}
                    resizeMode="cover"
                  />
                )}
                <Text style={styles.modalStoryContent}>{selectedStory.content}</Text>
              </>
            )}
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </ScrollView>
  );

  const renderPremium = () => (
    <ScrollView style={styles.container} contentContainerStyle={styles.scrollContent}>
      <Text style={styles.sectionTitle}>Premium</Text>

      <View style={styles.premiumCard}>
        <Text style={styles.premiumTitle}>✨ Premium Özellikleri</Text>
        <View style={styles.premiumFeature}>
          <Text style={styles.premiumFeatureText}>• Sınırsız hikaye oluşturma</Text>
        </View>
        <View style={styles.premiumFeature}>
          <Text style={styles.premiumFeatureText}>• Reklamsız deneyim</Text>
        </View>
        <View style={styles.premiumFeature}>
          <Text style={styles.premiumFeatureText}>• Özel AI modelleri</Text>
        </View>
        <View style={styles.premiumFeature}>
          <Text style={styles.premiumFeatureText}>• Öncelikli destek</Text>
        </View>

        <TouchableOpacity
          style={styles.premiumButton}
          onPress={() => Alert.alert('Premium', 'Uygulama içi satın alma yakında eklenecek!')}
        >
          <Text style={styles.premiumButtonText}>🚀 Premium'a Geç</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.adPlaceholder}>
        <Text style={styles.adText}>📢 Reklam Alanı (AdMob yakında)</Text>
      </View>
    </ScrollView>
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.mainContainer}>
        {activeTab === 'home' && renderHome()}
        {activeTab === 'create' && renderCreate()}
        {activeTab === 'gallery' && renderGallery()}
        {activeTab === 'premium' && renderPremium()}

        <View style={styles.tabBar}>
          <TouchableOpacity
            style={styles.tabItem}
            onPress={() => setActiveTab('home')}
          >
            <Text style={[styles.tabIcon, activeTab === 'home' && styles.tabIconActive]}>🏠</Text>
            <Text style={[styles.tabLabel, activeTab === 'home' && styles.tabLabelActive]}>Ana Sayfa</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.tabItem}
            onPress={() => setActiveTab('create')}
          >
            <Text style={[styles.tabIcon, activeTab === 'create' && styles.tabIconActive]}>✍️</Text>
            <Text style={[styles.tabLabel, activeTab === 'create' && styles.tabLabelActive]}>Oluştur</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.tabItem}
            onPress={() => setActiveTab('gallery')}
          >
            <Text style={[styles.tabIcon, activeTab === 'gallery' && styles.tabIconActive]}>📚</Text>
            <Text style={[styles.tabLabel, activeTab === 'gallery' && styles.tabLabelActive]}>Galerim</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.tabItem}
            onPress={() => setActiveTab('premium')}
          >
            <Text style={[styles.tabIcon, activeTab === 'premium' && styles.tabIconActive]}>✨</Text>
            <Text style={[styles.tabLabel, activeTab === 'premium' && styles.tabLabelActive]}>Premium</Text>
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  mainContainer: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  scrollContent: {
    paddingBottom: 100,
  },
  header: {
    padding: 24,
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 32,
    fontWeight: 'bold',
    color: COLORS.text,
    marginBottom: 8,
  },
  headerSubtitle: {
    fontSize: 16,
    color: COLORS.textSecondary,
  },
  statsCard: {
    marginHorizontal: 24,
    padding: 16,
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    alignItems: 'center',
    marginBottom: 24,
  },
  statsText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#fff',
  },
  createButton: {
    marginHorizontal: 24,
    backgroundColor: COLORS.primary,
    padding: 20,
    borderRadius: 16,
    alignItems: 'center',
    marginBottom: 32,
  },
  createButtonText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#fff',
  },
  sectionTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: COLORS.text,
    marginHorizontal: 24,
    marginBottom: 16,
  },
  categoryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 16,
  },
  categoryCard: {
    width: (width - 64) / 2,
    margin: 8,
    padding: 20,
    backgroundColor: COLORS.cardBg,
    borderRadius: 16,
    alignItems: 'center',
    minHeight: 120,
    justifyContent: 'center',
  },
  categoryEmoji: {
    fontSize: 48,
    marginBottom: 12,
  },
  categoryName: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.text,
    textAlign: 'center',
  },
  label: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.text,
    marginHorizontal: 24,
    marginBottom: 12,
    marginTop: 8,
  },
  categoryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 16,
    marginBottom: 16,
  },
  categoryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: COLORS.cardBg,
    borderRadius: 20,
    margin: 4,
  },
  categoryChipSelected: {
    backgroundColor: COLORS.primary,
  },
  categoryChipEmoji: {
    fontSize: 20,
    marginRight: 6,
  },
  categoryChipText: {
    fontSize: 14,
    color: COLORS.text,
  },
  categoryChipTextSelected: {
    color: '#fff',
    fontWeight: 'bold',
  },
  input: {
    marginHorizontal: 24,
    padding: 16,
    backgroundColor: COLORS.cardBg,
    borderRadius: 12,
    color: COLORS.text,
    fontSize: 16,
    minHeight: 120,
    textAlignVertical: 'top',
    marginBottom: 24,
  },
  generateButton: {
    marginHorizontal: 24,
    backgroundColor: COLORS.secondary,
    padding: 18,
    borderRadius: 12,
    alignItems: 'center',
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  generateButtonText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#fff',
  },
  resultCard: {
    marginHorizontal: 24,
    marginTop: 24,
    padding: 20,
    backgroundColor: COLORS.cardBg,
    borderRadius: 16,
  },
  storyTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: COLORS.text,
    marginBottom: 16,
  },
  storyContent: {
    fontSize: 16,
    lineHeight: 24,
    color: COLORS.textSecondary,
    marginBottom: 16,
  },
  imageLoading: {
    alignItems: 'center',
    padding: 32,
  },
  imageLoadingText: {
    marginTop: 12,
    color: COLORS.textSecondary,
  },
  storyImage: {
    width: '100%',
    height: 250,
    borderRadius: 12,
    marginBottom: 16,
  },
  saveButton: {
    backgroundColor: COLORS.success,
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  saveButtonText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#fff',
  },
  galleryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 16,
  },
  galleryCard: {
    width: (width - 64) / 2,
    margin: 8,
    backgroundColor: COLORS.cardBg,
    borderRadius: 16,
    overflow: 'hidden',
  },
  galleryImage: {
    width: '100%',
    height: 150,
  },
  galleryCardContent: {
    padding: 12,
  },
  galleryCardTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    color: COLORS.text,
    marginBottom: 4,
  },
  galleryCardDate: {
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  emptyState: {
    alignItems: 'center',
    marginTop: 60,
  },
  emptyStateText: {
    fontSize: 20,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  emptyStateSubtext: {
    fontSize: 16,
    color: COLORS.textSecondary,
    marginTop: 8,
  },
  modalContainer: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.cardBg,
  },
  modalCloseText: {
    fontSize: 16,
    color: COLORS.primary,
    fontWeight: '600',
  },
  modalDeleteText: {
    fontSize: 16,
    color: COLORS.error,
    fontWeight: '600',
  },
  modalContent: {
    padding: 24,
  },
  modalTitle: {
    fontSize: 26,
    fontWeight: 'bold',
    color: COLORS.text,
    marginBottom: 20,
  },
  modalImage: {
    width: '100%',
    height: 300,
    borderRadius: 16,
    marginBottom: 20,
  },
  modalStoryContent: {
    fontSize: 16,
    lineHeight: 26,
    color: COLORS.textSecondary,
  },
  premiumCard: {
    marginHorizontal: 24,
    padding: 24,
    backgroundColor: COLORS.cardBg,
    borderRadius: 16,
    marginBottom: 24,
  },
  premiumTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: COLORS.text,
    marginBottom: 20,
  },
  premiumFeature: {
    marginBottom: 12,
  },
  premiumFeatureText: {
    fontSize: 16,
    color: COLORS.textSecondary,
  },
  premiumButton: {
    backgroundColor: COLORS.accent,
    padding: 18,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 20,
  },
  premiumButtonText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#fff',
  },
  adPlaceholder: {
    marginHorizontal: 24,
    padding: 40,
    backgroundColor: COLORS.cardBg,
    borderRadius: 12,
    alignItems: 'center',
  },
  adText: {
    fontSize: 14,
    color: COLORS.textSecondary,
  },
  tabBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    backgroundColor: COLORS.cardBg,
    borderTopWidth: 1,
    borderTopColor: COLORS.background,
    paddingBottom: Platform.OS === 'ios' ? 20 : 8,
    paddingTop: 8,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
  },
  tabIcon: {
    fontSize: 24,
    marginBottom: 4,
    opacity: 0.5,
  },
  tabIconActive: {
    opacity: 1,
  },
  tabLabel: {
    fontSize: 11,
    color: COLORS.textSecondary,
  },
  tabLabelActive: {
    color: COLORS.primary,
    fontWeight: 'bold',
  },
});