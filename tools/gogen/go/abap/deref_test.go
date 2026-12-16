package abap

import "testing"

// ref->* of an initial reference is DATREF_NOT_ASSIGNED, not a refusal (#1011)
func TestDerefAsInitial(t *testing.T) {
	defer func() {
		got, ok := recover().(ArithmeticError)
		if !ok || got.Class != "DATREF_NOT_ASSIGNED" {
			t.Fatalf("panic = %#v, want DATREF_NOT_ASSIGNED", got)
		}
	}()
	DerefAs[string](Data{}, "r->*")
}

func TestDerefAsBound(t *testing.T) {
	s := "hi"
	if p := DerefAs[string](Data{P: &s}, "r->*"); p != &s {
		t.Fatal("DerefAs does not give the bound value")
	}
}
