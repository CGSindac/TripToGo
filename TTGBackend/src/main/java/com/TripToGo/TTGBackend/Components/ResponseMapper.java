package com.TripToGo.TTGBackend.Components;

// Maps a model 'S' to a DTO 'T'
public interface ResponseMapper<S, T> {
    T toDTO(S source);
}
