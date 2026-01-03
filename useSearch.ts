import { useState, useCallback, useRef, useEffect } from 'react';
import { useQuery } from 'react-query';
import api from '../services/api';
import { SearchResult, SearchFilters, Anime } from '../types';
import { debounce } from 'lodash';

interface UseSearchOptions {
  debounceMs?: number;
  cacheTime?: number;
}

export function useSearch(options: UseSearchOptions = {}) {
  const { debounceMs = 300, cacheTime = 5 * 60 * 1000 } = options;
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<SearchFilters>({});
  const [results, setResults] = useState<SearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  const { data, isLoading, error } = useQuery(
    ['search', query, filters],
    () => {
      if (!query.trim()) return Promise.resolve({ data: [] });
      return api
        .get('/anime/search', { params: { q: query, ...filters } })
        .then((res) => res.data.data);
    },
    {
      enabled: query.length > 0,
      staleTime: cacheTime,
      cacheTime,
    }
  );

  useEffect(() => {
    if (data) {
      setResults(data);
    }
  }, [data]);

  const handleSearch = useCallback(
    debounce((searchQuery: string) => {
      setQuery(searchQuery);
      setIsSearching(!!searchQuery);
    }, debounceMs),
    [debounceMs]
  );

  const updateFilters = useCallback((newFilters: Partial<SearchFilters>) => {
    setFilters((prev) => ({ ...prev, ...newFilters }));
  }, []);

  const clearSearch = useCallback(() => {
    setQuery('');
    setResults([]);
    setFilters({});
    setIsSearching(false);
  }, []);

  return {
    query,
    filters,
    results,
    isLoading: isLoading || isSearching,
    error,
    handleSearch,
    updateFilters,
    clearSearch,
    setQuery,
  };
}

export function useAnimeSearch() {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedFilters, setSelectedFilters] = useState<SearchFilters>({
    genres: [],
    status: undefined,
    min_rating: 0,
  });

  const { data: animes, isLoading } = useQuery(
    ['anime_search', searchTerm, selectedFilters],
    () => {
      const params = {
        q: searchTerm,
        ...selectedFilters,
      };
      return api.get('/anime/search', { params }).then((res) => res.data.data);
    },
    { enabled: searchTerm.length > 0 }
  );

  const handleGenreFilter = useCallback((genre: string) => {
    setSelectedFilters((prev) => {
      const genres = prev.genres || [];
      if (genres.includes(genre)) {
        return { ...prev, genres: genres.filter((g) => g !== genre) };
      } else {
        return { ...prev, genres: [...genres, genre] };
      }
    });
  }, []);

  const handleStatusFilter = useCallback((status: string) => {
    setSelectedFilters((prev) => ({ ...prev, status }));
  }, []);

  const handleRatingFilter = useCallback((minRating: number) => {
    setSelectedFilters((prev) => ({ ...prev, min_rating: minRating }));
  }, []);

  const clearFilters = useCallback(() => {
    setSearchTerm('');
    setSelectedFilters({ genres: [], status: undefined, min_rating: 0 });
  }, []);

  return {
    searchTerm,
    setSearchTerm,
    animes: animes || [],
    isLoading,
    selectedFilters,
    handleGenreFilter,
    handleStatusFilter,
    handleRatingFilter,
    clearFilters,
  };
}

export function useAdvancedSearch() {
  const [advancedQuery, setAdvancedQuery] = useState({
    title: '',
    genres: [] as string[],
    status: '' as string,
    year: '',
    minRating: 0,
    maxRating: 10,
  });

  const { data: results, isLoading } = useQuery(
    ['advanced_search', advancedQuery],
    () => {
      return api
        .get('/anime/search', {
          params: {
            q: advancedQuery.title,
            genres: advancedQuery.genres,
            status: advancedQuery.status,
            min_rating: advancedQuery.minRating,
          },
        })
        .then((res) => res.data.data);
    },
    { enabled: !!advancedQuery.title }
  );

  const updateQuery = useCallback((field: string, value: any) => {
    setAdvancedQuery((prev) => ({ ...prev, [field]: value }));
  }, []);

  const resetQuery = useCallback(() => {
    setAdvancedQuery({
      title: '',
      genres: [],
      status: '',
      year: '',
      minRating: 0,
      maxRating: 10,
    });
  }, []);

  return {
    advancedQuery,
    updateQuery,
    resetQuery,
    results: results || [],
    isLoading,
  };
}

export function useVoiceSearch() {
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const recognitionRef = useRef<any>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (SpeechRecognition) {
        recognitionRef.current = new SpeechRecognition();
        recognitionRef.current.continuous = false;
        recognitionRef.current.interimResults = false;
        recognitionRef.current.language = 'en-US';

        recognitionRef.current.onresult = (event: any) => {
          let interimTranscript = '';
          for (let i = event.resultIndex; i < event.results.length; ++i) {
            const transcript = event.results[i][0].transcript;
            if (event.results[i].isFinal) {
              setTranscript(transcript);
            } else {
              interimTranscript += transcript;
            }
          }
        };

        recognitionRef.current.onerror = () => {
          setIsListening(false);
        };

        recognitionRef.current.onend = () => {
          setIsListening(false);
        };
      }
    }
  }, []);

  const startListening = useCallback(() => {
    if (recognitionRef.current) {
      setIsListening(true);
      recognitionRef.current.start();
    }
  }, []);

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
    }
  }, []);

  const clearTranscript = useCallback(() => {
    setTranscript('');
  }, []);

  return {
    transcript,
    isListening,
    startListening,
    stopListening,
    clearTranscript,
    isSupported: !!recognitionRef.current,
  };
}
